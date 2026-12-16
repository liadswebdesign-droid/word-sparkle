// matches/{host}/{guest} on the emulator (PLAN T5.4d): who may ask, answer, play and end, and what a move may be.
// Same family as rules.test.js; RULES_FILE works here too (the mutation check in docs/live.md).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import data from '../../src/gen/play.json';
import { PLAY_GAMES } from '../../src/play/index.js';
import { playPair } from '../../src/play/rounds.js';
import { familyIdFor, newCode, newKidId, parentKeyFor } from '../../src/lib/live-code.js';
import { MATCH_MOVES, MOVES_MAX } from '../../src/lib/live-schema.js';

const RULES = readFileSync(process.env.RULES_FILE || fileURLToPath(new URL('../../database.rules.json', import.meta.url)), 'utf8');
const TS = { '.sv': 'timestamp' };
const recipe = { v: 2, skin: 'caramel', hair: 'wavy', hairColor: 'chocolate', outfit: 'popstar', face: 'happy' };

let env;
let F;
const [KA, KB, KC] = [newKidId(), newKidId(), newKidId()];
const db = (uid) => env.authenticatedContext(uid).database();
const at = (uid, path = '') => db(uid).ref(`${F}/matches/${KA}/${KB}${path && `/${path}`}`); // A asked B
const admin = async (fn) => env.withSecurityRulesDisabled((ctx) => fn(ctx.database()));
/** A match in progress: `moves` are already there. */
const on = (game, moves = {}, ans = 'in') => admin((d) => d.ref(`${F}/matches/${KA}/${KB}`).set({ game, t: Date.now(), ...(ans && { ans }), ...(Object.keys(moves).length && { moves }) }));
const hit = (n, seat, more) => ({ type: 'hit', card: 1, n, seat, ...more });

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-word-sparkle', database: { rules: RULES } });
});
afterAll(async () => env?.cleanup());

// Parent device P; kid devices A, B and C, a girl each. X is nobody.
beforeEach(async () => {
  await env.clearDatabase();
  const fid = await familyIdFor(newCode());
  const pk = await parentKeyFor(fid, newCode());
  F = `families/${fid}`;
  await assertSucceeds(db('P').ref(F).update({ meta: { v: 1, by: 'P', t: TS }, [`pkeys/${pk}`]: true, 'devices/P': { role: 'parent', pk, t: TS } }));
  for (const [uid, kid] of [['A', KA], ['B', KB], ['C', KC]]) {
    await assertSucceeds(db(uid).ref(`${F}/devices/${uid}`).set({ role: 'kid', t: TS }));
    await assertSucceeds(db(uid).ref(F).update({ [`devices/${uid}/kids/${kid}`]: true, [`kids/${kid}`]: { nick: 'Star', recipe, t: TS } }));
  }
});

describe('asking and answering', () => {
  it('she asks, her sister says yes, either ends it', async () => {
    await assertSucceeds(at('A').set({ game: 'rhyme', t: TS }));
    await assertSucceeds(at('B').once('value'));
    await assertSucceeds(at('B', 'ans').set('in'));
    await assertSucceeds(at('B').remove());
    await assertSucceeds(at('A').set({ game: 'board', t: TS }));
    await assertSucceeds(at('A').remove());
  });
  it('she asks only as herself, a sister who exists, with a real game and nothing more', async () => {
    const ok = { game: 'rhyme', t: TS };
    const to = (uid, host, guest, v = ok) => db(uid).ref(`${F}/matches/${host}/${guest}`).set(v);
    await assertFails(to('B', KA, KB)); // as her sister
    await assertFails(to('A', KA, KA));
    await assertFails(to('A', KA, newKidId()));
    await assertFails(to('X', KA, KB)); // a stranger
    await assertFails(to('P', KA, KB)); // a parent device holds no girl
    for (const bad of [{ game: 'chess' }, { game: 'come and play' }, { t: 5 }, { ans: 'in' }, { moves: { 0: hit(0, 0) } }, { stage: 3 }, { note: 'x' }]) {
      await assertFails(to('A', KA, KB, { ...ok, ...bad }));
    }
    await assertFails(to('A', KA, KB, { t: TS }));
    await assertSucceeds(to('A', KA, KB));
    await assertFails(to('A', KA, KB, { game: 'silly', t: TS })); // never over one that is there
  });
  it('only the guest answers, once, with in or no', async () => {
    await assertFails(at('B', 'ans').set('in')); // nobody asked
    await on('rhyme', {}, null);
    for (const uid of ['A', 'C', 'P', 'X']) await assertFails(at(uid, 'ans').set('in'));
    await assertFails(at('B', 'ans').set('maybe'));
    await assertSucceeds(at('B', 'ans').set('no'));
    await assertFails(at('B', 'ans').set('in'));
    await assertFails(at('B', 'ans').remove());
    await assertFails(at('B', 'game').set('silly'));
  });
  it('nobody but the two girls reads it; a parent may take it away, another sister may not', async () => {
    await on('rhyme');
    for (const uid of ['C', 'P', 'X']) await assertFails(at(uid).once('value'));
    for (const uid of ['A', 'B']) {
      await assertSucceeds(at(uid).once('value'));
      await assertFails(db(uid).ref(`${F}/matches`).once('value'));
      await assertFails(db(uid).ref(`${F}/matches/${KA}`).once('value'));
    }
    for (const uid of ['C', 'X']) await assertFails(at(uid).remove());
    await assertSucceeds(at('P').remove());
  });
});

describe('the moves', () => {
  it('every move of whole rounds of all five games is accepted, in order, each from its own tablet', async () => {
    for (const game of PLAY_GAMES) for (const stages of [[0, 11], [5, 1]]) {
      const { log } = playPair(game, { data, stages, seed: 3 })[0];
      await on(game.id);
      for (const m of log) await assertSucceeds(at('AB'[m.seat], `moves/${m.n}`).set(m));
    }
  }, 60000);
  it('a seat plays only from its own girl’s tablet', async () => {
    await on('rhyme', { 0: hit(0, 0) });
    await assertFails(at('A', 'moves/1').set(hit(1, 1)));
    await assertFails(at('B', 'moves/1').set(hit(1, 0)));
    for (const uid of ['C', 'P', 'X']) for (const seat of [0, 1]) await assertFails(at(uid, 'moves/1').set(hit(1, seat)));
    await assertFails(at('B', 'moves/1').set(hit(1, 2)));
    await assertSucceeds(at('B', 'moves/1').set(hit(1, 1)));
  });
  it('no move before "in", none after "no", none in a match that is gone', async () => {
    await on('rhyme', {}, null);
    await assertFails(at('A', 'moves/0').set(hit(0, 0)));
    await on('rhyme', {}, 'no');
    await assertFails(at('A', 'moves/0').set(hit(0, 0)));
    await at('A').remove();
    await assertFails(at('A', 'moves/0').set(hit(0, 0)));
    await on('rhyme');
    await assertSucceeds(at('A', 'moves/0').set(hit(0, 0)));
  });
  it('appended without a gap, under its own number, never edited or taken back', async () => {
    await on('rhyme', { 0: hit(0, 0) });
    await assertFails(at('A', 'moves/2').set(hit(2, 0))); // 1 is missing
    await assertFails(at('A', 'moves/1').set(hit(2, 0))); // another number
    await assertFails(at('A', 'moves/1').set(hit('1', 0)));
    for (const key of ['01', 'x', '1a', '-1']) await assertFails(at('A', `moves/${key}`).set(hit(Number(key) || 0, 0)));
    await assertFails(at('A', 'moves/0').set(hit(0, 0, { card: 2 })));
    await assertFails(at('A', 'moves/0/card').set(2));
    await assertFails(at('A', 'moves/0').remove());
    await assertFails(at('A', 'moves').set({ 0: hit(0, 0), 1: hit(1, 0) }));
    await assertSucceeds(at('A', 'moves/1').set(hit(1, 0)));
  });
  it(`at most ${MOVES_MAX} moves`, async () => {
    const full = Object.fromEntries(Array.from({ length: MOVES_MAX - 1 }, (_, n) => [n, hit(n, 0)]));
    await on('rhyme', full);
    await assertSucceeds(at('A', `moves/${MOVES_MAX - 1}`).set(hit(MOVES_MAX - 1, 0)));
    await assertFails(at('A', `moves/${MOVES_MAX}`).set(hit(MOVES_MAX, 0)));
  });
  it('only the moves of the game that is on', async () => {
    await on('silly');
    await assertFails(at('A', 'moves/0').set(hit(0, 0)));
    await assertFails(at('A', 'moves/0').set({ type: 'cheat', n: 0, seat: 0 }));
    await assertFails(at('A', 'moves/0').set({ type: 'read', n: 0, seat: 0 })); // its field is missing
    await assertFails(at('A', 'moves/0').set({ type: 'read', pic: 3, n: 0, seat: 0 })); // out of range
    await assertFails(at('A', 'moves/0').set({ type: 'read', pic: 1.5, n: 0, seat: 0 }));
    await assertFails(at('A', 'moves/0').set({ type: 'read', pic: 1, who: 1, n: 0, seat: 0 })); // a field of another move
    await assertSucceeds(at('A', 'moves/0').set({ type: 'read', pic: 1, n: 0, seat: 0 }));
  });

  /** One good move of every type of every game, taken from whole rounds (pass: the board is never that full there). */
  const samples = () => {
    const out = { 'board.pass': { type: 'pass', n: 0, seat: 0 }, 'board.swap': { type: 'swap', draw: ['a', 'b', 'c', 'd', 'e', 'sh'], n: 0, seat: 0 } };
    for (const game of PLAY_GAMES) for (const { log } of playPair(game, { data, stages: [4, 4], seed: 1 })) for (const m of log) out[`${game.id}.${m.type}`] ??= { ...m, n: 0, seat: 0 };
    return out;
  };
  /** Every place in a move that holds a string or a number, as a path. */
  const places = (v, path = []) => (typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => places(x, [...path, k])) : [path]);
  const put = (v, [k, ...rest], x) => (k === undefined ? x : Object.assign(Array.isArray(v) ? [...v] : { ...v }, { [k]: put(v[k], rest, x) }));
  const tries = async (key, v, why) => {
    const [game] = key.split('.');
    await on(game);
    await assertFails(at('A', 'moves/0').set(v)).catch(() => { throw new Error(`${key}: ${why} was accepted: ${JSON.stringify(v)}`); });
  };

  it('free text is refused in every place of every move, and so is a wrong type', async () => {
    const all = samples();
    expect(Object.keys(all).sort()).toEqual(Object.entries(MATCH_MOVES).flatMap(([g, types]) => Object.keys(types).map((t) => `${g}.${t}`)).sort());
    for (const [key, m] of Object.entries(all)) {
      await on(key.split('.')[0]);
      await assertSucceeds(at('A', 'moves/0').set(m));
      const seen = new Set();
      for (const path of places(m)) {
        const kind = path.map((p) => (/^\d+$/.test(p) ? '#' : p)).join('/'); // one place of a list stands for all
        if (seen.has(kind)) continue;
        seen.add(kind);
        for (const bad of ['see you at home', 'Ava', '', 99999999999, -1, true, { a: 1 }]) await tries(key, put(m, path, bad), path.join('/'));
      }
    }
  }, 120000);
  it('an extra field is refused everywhere, a stage above all', async () => {
    for (const [key, m] of Object.entries(samples())) {
      for (const f of ['stage', 'misses', 'hint', 'note']) await tries(key, { ...m, [f]: 3 }, f);
    }
    const pool = samples()['guess.deal'];
    await tries('guess.deal', put(pool, ['pool', '0'], { ...pool.pool[0], stage: 3 }), 'pool/0/stage');
  }, 60000);
  it('a list longer than the game ever makes is refused', async () => {
    const all = samples();
    const long = (n, x) => Array.from({ length: n }, () => x);
    await tries('board.deal', { ...all['board.deal'], rack: long(7, 'a') }, '7 tiles');
    await tries('board.play', { ...all['board.play'], at: Array.from({ length: 7 }, (_, i) => [0, i]) }, '7 places');
    await tries('board.play', { ...all['board.play'], at: [[0, 24, 1]] }, 'a third number');
    await tries('board.play', { ...all['board.play'], at: [[0, 49]] }, 'square 49');
    await tries('garden.deal', { ...all['garden.deal'], ids: long(131, 'abc') }, '131 ids');
    await tries('garden.grow', { ...all['garden.grow'], use: long(9, 1) }, '9 tiles');
    await tries('guess.deal', { ...all['guess.deal'], pool: long(9, all['guess.deal'].pool[0]) }, '9 words');
    await tries('guess.clue', { ...all['guess.clue'], send: [0, 1, 2, 3] }, '4 clues');
    await tries('rhyme.deal', { ...all['rhyme.deal'], ids: long(301, 'ab').join('.') }, '902 characters');
    await tries('silly.deal', { ...all['silly.deal'], who: long(101, 'ab').join('.') }, '302 characters');
    await tries('silly.deal', { ...all['silly.deal'], f: [1, 2, 3, 4] }, '4 numbers');
  });
});
