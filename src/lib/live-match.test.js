// lib/live-match.js over a pretend server that keeps moves as the real database does (no empty lists, lists as objects,
// fields in another order): whole rounds of all five games on two tablets, and the sister who goes away.
import { describe, expect, it } from 'vitest';
import data from '../gen/play.json';
import { PLAY_GAMES, gameById } from '../play/index.js';
import { playPair } from '../play/rounds.js';
import { MATCH_MOVES, MOVES_MAX, listFrom, moveFrom } from './live-schema.js';
import { joinMatch } from './live-match.js';

/** What the database makes of a value: sorted keys, lists as objects, nothing empty. */
const stored = (v) => {
  if (v === null || typeof v !== 'object') return v;
  const out = Object.entries(v).map(([k, x]) => [k, stored(x)]).filter(([, x]) => x !== undefined && x !== null).sort(([a], [b]) => (a < b ? -1 : 1));
  return out.length ? Object.fromEntries(out) : undefined;
};
const tick = () => new Promise((done) => setTimeout(done, 0));

function server(game) {
  let moves = {};
  let up = true;
  const subs = new Set();
  const tell = () => [...subs].forEach((cb) => cb(up ? { game, moves: (listFrom(moves) ?? []).map((m) => moveFrom(game, m)) } : null));
  return {
    end: () => { up = false; tell(); },
    get moves() { return moves; },
    wire: () => ({
      watch: (cb) => { subs.add(cb); setTimeout(tell, 0); return () => subs.delete(cb); },
      send: async (move) => {
        if (!up || moves[move.n]) throw new Error('permission_denied');
        moves = { ...moves, [move.n]: stored(move) };
        setTimeout(tell, 0);
      },
      end: () => { up = false; setTimeout(tell, 0); },
    }),
  };
}
const tablets = (game, stages, srv, seed = 'x') => [0, 1].map((seat) => joinMatch(game, { data, stage: stages[seat], seed: `${seed}${seat}`, seen: [], seat, wire: srv.wire() }));
const bot = (t) => { const c = t.m.ctx(t.seat); return t.m.game.ready?.(t.m.state, t.seat, c) ?? t.m.game.bot(t.m.state, t.seat, c); };
/** Plays on for `turns` moves (or to the end), each tablet on its own turn, taking the other's moves as a screen does. */
async function playOn(pair, turns = 200) {
  for (let n = 0; n < turns && !pair[0].m.over; n++) {
    const me = pair[0].m.turn;
    expect(pair[me].play(bot(pair[me]))).toBeTruthy();
    expect(await pair[1 - me].next()).toBe(true);
  }
}

describe('the moves on the wire (live-schema.js MATCH_MOVES)', () => {
  it('names every game of the menu', () => {
    expect(Object.keys(MATCH_MOVES).sort()).toEqual(PLAY_GAMES.map((g) => g.id).sort());
  });
  it('every move comes back as the very same object, at every stage', () => {
    for (const game of PLAY_GAMES) for (const stages of [[0, 11], [11, 11], [5, 2]]) for (let seed = 0; seed < 6; seed++) {
      const { log } = playPair(game, { data, stages, seed })[0];
      expect(log.length).toBeLessThan(MOVES_MAX / 4);
      for (const move of log) expect(JSON.stringify(moveFrom(game.id, stored(move)))).toBe(JSON.stringify(move));
    }
  });
  it('anything else is no move', () => {
    const ok = { type: 'hit', card: 1, n: 2, seat: 0 };
    expect(moveFrom('rhyme', ok)).toEqual(ok);
    expect(moveFrom('rhyme', { ...ok, stage: 4 })).toEqual(ok); // nothing more than its own fields
    for (const bad of [null, 5, {}, { ...ok, type: 'grow' }, { ...ok, card: 'x' }, { type: 'hit', n: 2, seat: 0 }]) expect(moveFrom('rhyme', bad)).toBe(null);
    expect(moveFrom('board', { type: 'play', at: { 0: { 0: 1, 1: 24 }, 2: { 0: 2, 1: 25 } }, draw: { 0: 'a' }, n: 2, seat: 0 })).toBe(null); // a gap
    expect(moveFrom('chess', ok)).toBe(null);
  });
});

describe('lib/live-match.js', () => {
  it('whole rounds of all five games, two stages: both logs and states are the same, and the match is taken away', async () => {
    for (const game of PLAY_GAMES) {
      const srv = server(game.id);
      const pair = tablets(game, [2, 7], srv);
      await Promise.all(pair.map((t) => t.ready));
      expect(pair.map((t) => t.m.log.length)).toEqual([2, 2]);
      await playOn(pair);
      expect(pair[0].m.over && pair[1].m.over, game.id).toBe(true);
      expect(JSON.stringify(pair[0].m.log)).toBe(JSON.stringify(pair[1].m.log));
      expect(JSON.stringify(pair[0].m.state)).toBe(JSON.stringify(pair[1].m.state));
      await tick();
      await expect(srv.wire().send({ n: 99 })).rejects.toThrow(); // gone
    }
  });

  it('a move that lands while the last one is still shown waits: the state changes only in next()', async () => {
    const game = gameById('board');
    const pair = tablets(game, [3, 3], server('board'));
    await Promise.all(pair.map((t) => t.ready));
    const [a, b] = pair;
    a.play(game.ready(a.m.state, 0, a.m.ctx(0)) ?? { type: 'swap', draw: a.m.state.racks[0] });
    a.play(bot(a)); // two moves in a row
    await tick();
    const before = b.m.state;
    await tick();
    expect(b.m.state).toBe(before);
    expect(await b.next()).toBe(true);
    expect(await b.next()).toBe(true);
    expect(JSON.stringify(b.m.log)).toBe(JSON.stringify(a.m.log));
  });

  it('her sister goes away in the middle: the Unicorn takes the seat and the same log goes on to the party', async () => {
    for (const game of PLAY_GAMES) for (const stay of [0, 1]) {
      const srv = server(game.id);
      const pair = tablets(game, [4, 6], srv);
      await Promise.all(pair.map((t) => t.ready));
      await playOn(pair, 3);
      const t = pair[stay];
      const log = JSON.stringify(t.m.log);
      const { state } = t.m;
      let told = 0;
      t.onGone(() => told++);
      const waiting = t.m.turn !== stay ? t.next() : null;
      srv.end();
      if (waiting) expect(await waiting).toBe(false);
      else expect(told).toBe(1);
      expect(t.gone).toBe(true);
      t.friendSits();
      expect(JSON.stringify(t.m.log)).toBe(log);
      expect(t.m.state).toBe(state); // what she laid on the board stays there
      for (let n = 0; !t.m.over; n++) {
        expect(n).toBeLessThan(200);
        if (t.m.turn === stay) expect(t.play(bot(t))).toBeTruthy();
        else expect(t.m.play(1 - stay, t.m.think())).toBeTruthy();
      }
      expect(JSON.stringify(t.m.log).startsWith(log.slice(0, -1))).toBe(true);
    }
  });

  it('her last move still arrives when she leaves right after it', async () => {
    const srv = server('rhyme');
    const pair = tablets(gameById('rhyme'), [4, 4], srv);
    await Promise.all(pair.map((t) => t.ready));
    pair[0].play(bot(pair[0]));
    await tick();
    srv.end();
    expect(pair[1].gone).toBe(false);
    expect(await pair[1].next()).toBe(true);
    expect(pair[1].gone).toBe(true);
    expect(await pair[1].next()).toBe(false);
  });

  it('gone before the deal: she still has a whole round, with the Unicorn', async () => {
    for (const seat of [0, 1]) {
      const srv = server('garden');
      const t = joinMatch(gameById('garden'), { data, stage: 3, seed: 'y', seen: [], seat, wire: srv.wire() });
      srv.end();
      await t.ready;
      t.friendSits();
      expect(t.m.log).toHaveLength(2);
      expect(t.m.state.tiles).toHaveLength(7);
    }
  });

  it('a move the other tablet refuses (two versions of the game) ends it for both', async () => {
    const srv = server('rhyme');
    const pair = tablets(gameById('rhyme'), [4, 4], srv);
    await Promise.all(pair.map((t) => t.ready));
    const wrong = [0, 1, 2, 3].find((c) => c !== pair[0].m.game.bot(pair[0].m.state).card);
    await srv.wire().send({ type: 'hit', card: wrong, n: 2, seat: 0 });
    expect(await pair[1].next()).toBe(false);
    expect(pair[1].gone).toBe(true);
    await expect(srv.wire().send({ n: 3 })).rejects.toThrow(); // and the match is off the server, so the other tablet hears it too
  });
});
