import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import data from './fixture.json';
import { createRng, int } from './rng.js';
import { createDict, dictOf } from './dict.js';
import { createMatch, replay, MOVE_MAX_BYTES } from './match.js';
import { PLAY_GAMES, gameById } from './index.js';
import { board, check, dealRack, HEARTS, movesFor, playMove, STAR } from './board.js';
import { check as gardenCheck, garden } from './garden.js';
import { ALL_LINES, LINES } from './lines.js';
import { loadPlayData } from './data.js';

const at = (row, col) => row * 7 + col;
const freeze = (x) => { if (x && typeof x === 'object' && !Object.isFrozen(x)) { Object.freeze(x); Object.values(x).forEach(freeze); } return x; };
const pair = (stage, seed = 1) => [{ stage }, { stage, bot: true }];

describe('rng and data', () => {
  it('the same seed gives the same numbers, another seed others', () => {
    const run = (s) => { const r = createRng(s); return [r(), r(), r()]; };
    expect(run('a')).toEqual(run('a'));
    expect(run('a')).not.toEqual(run('b'));
    expect(run(5).every((x) => x >= 0 && x < 1)).toBe(true);
  });
  it('the data loads in the agreed shape', async () => {
    const d = await loadPlayData();
    expect(d.v).toBe(1);
    for (const [w, e] of Object.entries(d.words)) {
      expect(w).toMatch(/^[a-z]{2,8}$/);
      expect(e.t.replaceAll('-', '')).toBe(w);
      expect(e.s).toBeGreaterThanOrEqual(0);
    }
    for (const g of d.gardens) expect(dictOf(d).buildable(g.tiles, g.s).length).toBeGreaterThanOrEqual(8);
  });
  it('nothing in src/play uses Math.random, a clock or the page', () => {
    for (const f of readdirSync(new URL('.', import.meta.url)).filter((n) => n.endsWith('.js') && !n.endsWith('.test.js'))) {
      const code = readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '');
      expect(code, f).not.toMatch(/Math\.random|Date\.|setTimeout|window|document|localStorage/);
    }
  });
});

describe('dict', () => {
  const dict = createDict(data);
  it('knows words and their stages, and is not fooled by object keys', () => {
    expect(dict.isWord('ship')).toBe(true);
    expect(dict.stageOf('ship')).toBe(3);
    for (const w of ['constructor', 'toString', '__proto__', '', 'zzz']) expect(dict.isWord(w)).toBe(false);
  });
  it('builds a word from any cut of its letters', () => {
    expect(dict.buildable(['sh', 'i', 'p'], 3).find((x) => x.w === 'ship').use).toEqual([0, 1, 2]);
    expect(dict.buildable(['p', 'h', 's', 'i'], 3).find((x) => x.w === 'ship').use).toEqual([2, 1, 3, 0]);
    expect(dict.buildable(['sh', 'i', 'p'], 2).some((x) => x.w === 'ship')).toBe(false);
    expect(dict.buildable(['t', 'a'], 3).map((x) => x.w)).toEqual(['at']); // one tile, one use
  });
  it('extra words are hers alone: accepted, but never found, hinted or given a stage', () => {
    const { words, extra } = data;
    expect(extra.length).toBeGreaterThan(3);
    for (const w of extra) {
      expect(words[w]).toBe(undefined);
      expect(dict.isWord(w)).toBe(true);
      expect(dict.stageOf(w)).toBe(undefined);
      expect(dict.buildable([...w], 11).some((x) => x.w === w)).toBe(false);
    }
    const rack = ['k', 'e', 'g', 'z', 'z', 'q'];
    const s = { ...board.init(), racks: [rack, rack] };
    const at3 = [[0, at(3, 2)], [1, at(3, 3)], [2, at(3, 4)]];
    expect(check(s, 0, at3, data)).toMatchObject({ ok: true, pts: 3 });
    expect(check(s, 0, at3, { ...data, extra: undefined }).why).toBe('word'); // no list is an empty list
    expect(movesFor(s, 0, data, 11).some((m) => m.w === 'keg')).toBe(false);
    const g = { ...garden.init(), id: 'x', tiles: ['k', 'e', 'g', 'a', 't', 's', 'm'] };
    expect(gardenCheck(g, 'keg', data)).toBe('ok');
  });
  it('gives only tiles she has been taught', () => {
    expect(dict.tilesUpTo(0).map((x) => x.t).sort()).toEqual(['a', 'f', 'i', 'm', 'n', 'p', 's', 't']);
    expect(dict.tilesUpTo(2).some((x) => x.t === 'sh')).toBe(false);
    expect(dict.tilesUpTo(3).some((x) => x.t === 'sh')).toBe(true);
  });
});

describe('match', () => {
  it('both seats deal, the right seat starts, and the log replays to an equal state', () => {
    for (const game of PLAY_GAMES) {
      const m = createMatch(game, { seed: 7, data, seats: pair(3) });
      expect(m.turn).toBe(0);
      m.start();
      expect(m.log.map((x) => [x.n, x.seat, x.type])).toEqual([[0, 0, 'deal'], [1, 1, 'deal']]);
      const first = { guess: 1, silly: 1 }[game.id] ?? 0; // there the friend starts: it picks the first word, builds the first sentence
      expect(m.turn).toBe(first);
      expect(replay(game, data, JSON.parse(JSON.stringify(m.log)))).toEqual(m.state);
      expect(m.think() === null).toBe(first === 0); // only on the friend's turn
    }
  });
  it('an illegal or out-of-turn move returns the same state object and is not logged', () => {
    const m = createMatch(board, { seed: 7, data, seats: pair(3) });
    m.start();
    const { state } = m;
    const move = playMove(state, 0, movesFor(state, 0, data, 3)[0].at, m.ctx(0));
    expect(board.reduce(state, { ...move, n: 2, seat: 1 }, data)).toBe(state);
    expect(m.play(1, move)).toBe(null);
    expect(m.play(0, { type: 'nope' })).toBe(null);
    expect(m.log.length).toBe(2);
    expect(m.play(0, move)).toMatchObject({ n: 2, seat: 0, type: 'play' });
    expect(m.state).not.toBe(state);
    expect(m.turn).toBe(1);
  });
  it('another tablet: receive() takes only the other seat, the next number and a small move', () => {
    const here = createMatch(garden, { seed: 1, data, seats: [{ stage: 2 }, {}] });
    const there = createMatch(garden, { seed: 2, data, seats: [{}, { stage: 1 }] });
    const [a] = here.start();
    const [early] = there.start(); // numbered 0 there: the two deals crossed
    expect(here.receive(early)).toBe(false);
    const b = createMatch(garden, { seed: 2, data, seats: [{}, { stage: 1 }] });
    expect(b.receive(a)).toBe(true);
    const [second] = b.start();
    expect(second.n).toBe(1);
    expect(here.receive({ ...second, seat: 0 })).toBe(false);
    expect(here.receive({ ...second, pad: 'x'.repeat(MOVE_MAX_BYTES) })).toBe(false);
    expect(here.receive(second)).toBe(true);
    expect(here.state).toEqual(b.state);
    expect(data.gardens.find((g) => g.id === here.state.id).s).toBeLessThanOrEqual(1); // one both can read
  });
  it('junk from outside never throws and never changes a state', () => {
    const rng = createRng('junk');
    const bits = [null, undefined, 0, 1, -1, 2.5, 1e9, '', 'a', 'sh', 'constructor', [], {}, [[]], [[0, 24]], [[0, 24], [0, 25]], [[0, 24], [1, 24]], [0, 1], [0, 0], [99], ['a', 'b', 'c', 'd', 'e', 'f'], true, NaN];
    const any = () => bits[int(rng, bits.length)];
    for (const game of PLAY_GAMES) {
      const m = createMatch(game, { seed: 3, data, seats: pair(1) });
      m.start();
      for (const state of [freeze(game.init()), freeze(m.state)]) {
        for (let i = 0; i < 4000; i++) {
          const move = { n: any(), seat: int(rng, 2), type: ['deal', 'play', 'grow', 'swap', 'pass', 'x'][int(rng, 6)], at: any(), draw: any(), rack: any(), use: any(), ids: any(), r: any() };
          const next = game.reduce(state, move, data);
          if (next !== state) expect(['deal', 'swap', 'pass', 'grow', 'play']).toContain(move.type);
          expect(JSON.parse(JSON.stringify(next))).toEqual(next); // still plain JSON
        }
      }
      for (const move of bits) expect(m.receive(move)).toBe(false);
    }
  });
});

describe('Word Board', () => {
  const start = (rack, cells = {}) => {
    const s = { ...board.init(), racks: [rack, ['a', 't', 's', 'i', 'n', 'p']] };
    return freeze({ ...s, cells: s.cells.map((_, i) => (cells[i] ? { t: cells[i], seat: 1 } : null)) });
  };
  const rack = ['c', 'a', 't', 's', 'sh', 'z'];
  const cat = { [at(3, 2)]: 'c', [at(3, 3)]: 'a', [at(3, 4)]: 't' };
  it('the first word covers the star; then words touch', () => {
    const s = start(rack);
    expect(check(s, 0, [[0, at(0, 0)], [1, at(0, 1)], [2, at(0, 2)]], data).why).toBe('star');
    expect(check(s, 0, [[0, at(3, 2)], [1, at(3, 3)], [2, at(3, 4)]], data)).toMatchObject({ ok: true, pts: 3 });
    expect(check(s, 0, [[1, STAR]], data).why).toBe('short');
    const t = start(rack, cat);
    expect(check(t, 0, [[0, at(0, 0)], [1, at(0, 1)], [2, at(0, 2)]], data).why).toBe('touch');
  });
  it('one line, no gaps, known words only, and it names the unknown one', () => {
    const t = start(rack, cat);
    expect(check(t, 0, [[0, at(2, 2)], [1, at(4, 3)]], data).why).toBe('line');
    expect(check(t, 0, [[0, at(3, 1)], [3, at(3, 6)]], data).why).toBe('gap');
    expect(check(t, 0, [[5, at(3, 5)]], data)).toMatchObject({ ok: false, why: 'word', word: 'catz' });
    expect(check(t, 0, [[3, at(3, 5)]], data)).toMatchObject({ ok: true, pts: 4 }); // cats: every tile of the word
  });
  it('refuses tiles she does not hold, taken squares and repeats', () => {
    const t = start(rack, cat);
    for (const lay of [[[6, at(3, 5)]], [[3, at(3, 4)]], [[3, 49]], [[3, at(3, 5)], [3, at(3, 6)]], [[3, at(3, 5)], [0, at(3, 5)]], [], 'x', [[3]], null]) {
      expect(check(t, 0, lay, data).why).toBe('bad');
    }
  });
  it('heart squares add two, and crossing words all count', () => {
    const s = start(['t', 'a', 'p', 's', 'o', 'd'], { [at(0, 2)]: 'a' });
    expect(HEARTS).toContain(at(0, 3));
    expect(check(s, 0, [[0, at(0, 3)]], data)).toMatchObject({ ok: true, pts: 4 }); // "at" + heart
  });
  it('draws fill the used places and the two sides never mix', () => {
    const s = start(rack);
    const next = board.reduce(s, { n: 2, seat: 0, type: 'play', at: [[0, at(3, 2)], [1, at(3, 3)], [2, at(3, 4)]], draw: ['m', 'e', 'n'] }, data);
    expect(next.racks[0]).toEqual(['m', 'e', 'n', 's', 'sh', 'z']);
    expect(next.racks[1]).toBe(s.racks[1]);
    expect(next.last).toMatchObject({ seat: 0, words: ['cat'], pts: 3 });
    expect(next.made).toEqual([{ w: 'cat', seat: 0 }]);
    expect(board.reduce(s, { n: 2, seat: 0, type: 'play', at: [[0, at(3, 2)], [1, at(3, 3)], [2, at(3, 4)]], draw: ['m'] }, data)).toBe(s);
  });
  it('the move finder and the rules agree, and it finds what a blunt search finds', () => {
    for (let seed = 0; seed < 12; seed++) {
      const m = createMatch(board, { seed, data, seats: pair(3) });
      m.start();
      while (!m.over && m.log.length < 2 + (seed % 9)) m.play(m.turn, board.bot(m.state, m.turn, m.ctx(m.turn)));
      if (m.over) continue;
      const seat = m.turn;
      const moves = movesFor(m.state, seat, data, 3);
      for (const x of moves) {
        const c = check(m.state, seat, x.at, data);
        expect(c).toMatchObject({ ok: true, pts: x.pts });
        expect(c.words.some((y) => y.w === x.w)).toBe(true);
        expect(c.words.every((y) => dictOf(data).stageOf(y.w) <= 3)).toBe(true);
      }
      // every single tile and pair, tried everywhere
      const key = (lay) => lay.map(([r, c]) => `${m.state.racks[seat][r]}@${c}`).sort().join();
      const found = new Set(moves.map((x) => key(x.at)));
      const fits = (lay) => { const c = check(m.state, seat, lay, data); return c.ok && c.words.every((y) => dictOf(data).stageOf(y.w) <= 3); };
      for (let r = 0; r < 6; r++) for (let c = 0; c < 49; c++) {
        if (fits([[r, c]])) expect(found.has(key([[r, c]]))).toBe(true);
        for (let q = 0; q < 6; q++) for (const d of [1, 2, 7, 14]) {
          const lay = [[r, c], [q, c + d]];
          if (q !== r && c + d < 49 && fits(lay)) expect(found.has(key(lay))).toBe(true);
        }
      }
    }
  });
  it('a dealt rack always holds a word, at every stage, 300 times', () => {
    for (let stage = 0; stage <= 11; stage++) for (let seed = 0; seed < 300; seed++) {
      const tiles = dealRack({ stage, rng: createRng(`${stage}:${seed}`), data });
      expect(tiles.length).toBe(6);
      expect(dictOf(data).buildable(tiles, stage).some((x) => x.w.length > 2)).toBe(true);
    }
  });
  it('the hint works as it is, and stays the same while the board does', () => {
    const m = createMatch(board, { seed: 4, data, seats: pair(1) });
    m.start();
    const h = board.hint(m.state, 0, m.ctx(0));
    expect(board.hint(m.state, 0, m.ctx(0))).toEqual(h);
    expect(check(m.state, 0, h.at, data).ok).toBe(true);
  });
});

describe('Word Garden', () => {
  const begun = () => { const m = createMatch(garden, { seed: 9, data, seats: pair(2) }); m.start(); return m; };
  it('a word grows once; unknown words and borrowed tiles do nothing', () => {
    const m = begun();
    const { use, w } = garden.hint(m.state, 0, m.ctx(0));
    expect(m.play(0, { type: 'grow', use: [use[0], use[0]] })).toBe(null);
    expect(m.play(0, { type: 'grow', use: [0, 9] })).toBe(null);
    expect(m.play(0, { type: 'grow', use })).toBeTruthy();
    expect(m.state.made).toEqual([{ w, seat: 0 }]);
    m.play(1, m.think());
    expect(m.play(0, { type: 'grow', use })).toBe(null);
  });
  it('the next round brings another garden', () => {
    for (let seed = 0; seed < 40; seed++) {
      const a = createMatch(garden, { seed, data, seats: pair(2) });
      a.start();
      const b = createMatch(garden, { seed: seed + 100, data, seats: pair(2), seen: garden.used(a.state) });
      b.start();
      expect(b.state.id).not.toBe(a.state.id);
    }
  });
  it('a very long list of gardens still deals under 1 KB and still shares some with a lower stage', () => {
    const many = { ...data, gardens: Array.from({ length: 600 }, (_, i) => ({ ...data.gardens[0], id: `h${i}`, s: i % 12 })) };
    const high = garden.deal({ stage: 11, rng: createRng(1), data: many });
    const low = garden.deal({ stage: 1, rng: createRng(2), data: many });
    expect(JSON.stringify({ n: 1, seat: 1, type: 'deal', ...high }).length).toBeLessThan(MOVE_MAX_BYTES);
    expect(high.ids.some((id) => low.ids.includes(id))).toBe(true);
  });
});

describe('speed with thousands of words', () => {
  // made-up words of real tiles, as long and as varied as real ones; the real word list has the same size
  const rng = createRng('big');
  const heads = 'b c d f g h j k l m n p r s t v w sh ch th wh st tr br cl fl gr pl sp sn sk sl'.split(' ');
  const mids = 'a e i o u ai ee oa ar or oo ou a e i o u'.split(' ');
  const tails = 'b d g l m n p t ck ll ss ng nk st nd mp s x'.split(' ');
  const cut = (x) => (['sh', 'ch', 'th', 'wh', 'ck', 'll', 'ss', 'ng', 'nk', 'ai', 'ee', 'oa', 'ar', 'or', 'oo', 'ou'].includes(x) ? [x] : [...x]);
  const any = (l) => l[int(rng, l.length)];
  const words = { ...data.words };
  while (Object.keys(words).length < 4000) {
    const t = [any(heads), any(mids), any(tails), ...(rng() < 0.35 ? [any(mids), any(tails)] : [])].flatMap(cut);
    const w = t.join('');
    if (w.length <= 8 && !words[w]) words[w] = { s: 1 + int(rng, 11), t: t.join('-') };
  }
  const big = { ...data, words };
  it.each(['made-up', 'real'])('%s list: a friend move, a hint and a new rack on a busy board each take well under 150 ms', async (kind) => {
    const list = kind === 'real' ? { ...(await loadPlayData()) } : big; // a copy: its dictionary is built here
    const t0 = performance.now();
    dictOf(list);
    const build = performance.now() - t0;
    const worst = { bot: 0, hint: 0, ready: 0 };
    const time = (k, fn) => { const t = performance.now(); const r = fn(); worst[k] = Math.max(worst[k], performance.now() - t); return r; };
    for (let seed = 0; seed < 30; seed++) {
      const m = createMatch(board, { seed, data: list, seats: pair(11) });
      m.start();
      while (!m.over) {
        const seat = m.turn;
        time('hint', () => board.hint(m.state, seat, m.ctx(seat)));
        time('ready', () => board.ready(m.state, seat, m.ctx(seat)));
        m.play(seat, time('bot', () => board.bot(m.state, seat, m.ctx(seat))));
      }
    }
    if (process.env.PLAY_REPORT) console.log(`board speed, ${kind}, ${Object.keys(list.words).length} words: dictionary ${build.toFixed(0)} ms, worst bot ${worst.bot.toFixed(1)} ms, hint ${worst.hint.toFixed(1)} ms, ready ${worst.ready.toFixed(1)} ms`);
    // shared CI machines run this 3-4x slower and noisier than a dev Mac (169 ms there vs about 50 ms here on 2026-12-17);
    // 400 still catches any real slowdown there, 150 holds here
    expect(Math.max(worst.bot, worst.hint, worst.ready)).toBeLessThan(process.env.CI ? 400 : 150);
  });
});

describe('the real lists fit the games', () => {
  it('every stage: racks hold a word, tiles fit the board, and gardens can be read and filled', async () => {
    const real = await loadPlayData();
    const dict = dictOf(real);
    for (let stage = 0; stage <= 11; stage++) {
      expect(dict.tilesUpTo(stage).filter((x) => x.t.length > 4)).toEqual([]);
      for (let seed = 0; seed < 100; seed++) {
        const tiles = dealRack({ stage, rng: createRng(`${stage}:${seed}`), data: real });
        expect(dict.buildable(tiles, stage).some((x) => x.w.length > 2)).toBe(true);
      }
      expect(real.gardens.filter((g) => g.s <= stage).length).toBeGreaterThan(1); // the next round can bring another
    }
    for (const g of real.gardens) {
      expect(g.tiles.length, g.id).toBe(7);
      expect(dict.buildable(g.tiles, g.s).length, g.id).toBeGreaterThanOrEqual(8);
    }
    expect(real.extra.filter((w) => real.words[w])).toEqual([]);
  });
});

describe('the registry and the lines', () => {
  it('every game has the whole contract, and lines for its start and its party', () => {
    expect(new Set(PLAY_GAMES.map((g) => g.id)).size).toBe(PLAY_GAMES.length);
    for (const g of PLAY_GAMES) {
      expect(gameById(g.id)).toBe(g);
      for (const f of ['deal', 'init', 'reduce', 'turnOf', 'over', 'bot']) expect(typeof g[f], `${g.id}.${f}`).toBe('function');
      expect(typeof g.title).toBe('string');
      expect(typeof g.team).toBe('boolean');
      expect(g.init()).toMatchObject({ last: null, made: [] });
      expect(LINES.start[g.id]?.text).toBeTruthy();
      expect(LINES.party[g.id]?.text).toBeTruthy();
    }
  });
  it('lines are short and kind: no winning or losing, no clocks, no "wrong"', () => {
    for (const { text } of ALL_LINES) {
      expect(text.split(' ').length).toBeLessThanOrEqual(9);
      expect(text).not.toMatch(/\b(win|won|lose|lost|beat|score|points?|wrong|bad|fast|hurry|quick|time|not a word|computer)\b/i);
    }
    for (const l of Object.values(LINES.note)) expect(l.speaker).toBe('narrator'); // the Unicorn says nothing about a miss
  });
});
