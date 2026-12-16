// Guess My Word, Rhyme Ping-Pong and Silly Sentence Swap on the real lists, at all twelve stages (PLAN T5.4 SPEC).
// PLAY_REPORT=1 prints the numbers.
import { beforeAll, describe, expect, it } from 'vitest';
import { loadPlayData } from './data.js';
import { dictOf } from './dict.js';
import { createMatch, MOVE_MAX_BYTES, replay } from './match.js';
import { createRng, int, pick } from './rng.js';
import { playPair, playRound } from './rounds.js';
import { alike, check, cluesOf, guess, guesserOf, pictureOf, puzzle, SEND_MAX, TRAY, WORDS } from './guess.js';
import { CARDS, HITS, isRhyme, nearSound, rhyme, rimeAt, RUN } from './rhyme.js';
import { builderOf, isSentence, KINDS, partsIn, partsOf, PICS, sentenceOf, silly, SENTENCES, tooAlike } from './silly.js';

const STAGES = [...Array(12).keys()];
const PAIRS = [[2, 6], [6, 2], [0, 11], [11, 0], [0, 0], [5, 8]];
const ROUNDS = 60;
const report = (...a) => process.env.PLAY_REPORT && console.log(...a);
const bytes = (x) => JSON.stringify(x).length;
const hasStage = (x) => (x && typeof x === 'object' ? Object.entries(x).some(([k, v]) => k === 's' || k === 'stage' || hasStage(v)) : false);

let data;
let stageOf;
beforeAll(async () => { data = await loadPlayData(); stageOf = dictOf(data).stageOf; });

/** A round step by step: visit(state, turn) before every move. */
function walk(game, seats, seed, visit, seen = []) {
  const m = createMatch(game, { seed, data, seen, seats: seats.map((stage) => ({ stage })) });
  m.start();
  while (!m.over) {
    visit(m.state, m.turn, m);
    const move = game.bot(m.state, m.turn, m.ctx(m.turn));
    if (!m.play(m.turn, move)) throw new Error(`refused ${JSON.stringify(move)}`);
  }
  return m;
}

describe.each([['guess', guess, WORDS], ['rhyme', rhyme, HITS], ['silly', silly, SENTENCES]])('%s: every round', (id, game, size) => {
  it('ends at every stage, replays to the same state, keeps its moves small and holds no stage', () => {
    let biggest = 0;
    for (const stage of STAGES) for (let seed = 0; seed < ROUNDS; seed++) {
      const m = playRound(game, { data, stage, seed });
      expect(m.state.made.length).toBe(size);
      expect(m.turn).toBe(null);
      biggest = Math.max(biggest, ...m.log.map(bytes));
      expect(hasStage(m.log) || hasStage(m.state)).toBe(false);
      if (seed < 10) expect(replay(game, data, JSON.parse(JSON.stringify(m.log)))).toEqual(m.state);
    }
    report(`${id}: biggest move ${biggest} B`);
    expect(biggest).toBeLessThan(MOVE_MAX_BYTES);
  });
  it('plays between two tablets at unequal stages, in either seat, after rounds of their own', () => {
    for (const stages of PAIRS) for (let seed = 0; seed < 25; seed++) {
      const seen = stages.map((stage, i) => (seed % 2 ? game.used(playRound(game, { data, stage, seed: `${seed}:${i}` }).state) : []));
      const [a, b] = playPair(game, { data, stages, seed, seen });
      expect(a.state).toEqual(b.state);
      expect(a.state.made.length).toBe(size);
      expect(bytes(a.log[0])).toBeLessThan(MOVE_MAX_BYTES);
    }
  });
  it('a second round brings other things', () => {
    for (const stage of STAGES.slice(1)) for (let seed = 0; seed < 10; seed++) {
      const one = playRound(game, { data, stage, seed });
      const two = playRound(game, { data, stage, seed: `${seed}b`, seen: game.used(one.state) });
      const again = two.state.made.filter((x) => one.state.made.some((y) => y.w === x.w));
      expect(again.length, `${id} stage ${stage}`).toBeLessThanOrEqual(stage === 1 ? 2 : 0);
    }
  });
  it('junk never throws, and nobody moves out of turn', () => {
    const rng = createRng(`junk:${id}`);
    const bits = [null, undefined, 0, 1, 2, 3, -1, 7, 2.5, 1e9, '', 'a', 'at.ap', '__proto__', 'constructor', [], {}, [0], [0, 1], [0, 0], [1, 2, 3], [5, 4, 3, 2], [9], [null], [{}], [{ w: 'cat', t: 'c-a-t' }], [{ w: 'constructor', t: 'c-a-t-s-p-i-n-m' }], [0, 0, 0], [1, 1, 1], true, NaN];
    const any = () => pick(rng, bits);
    const legal = { guess: ['deal', 'clue', 'fill'], rhyme: ['deal', 'hit'], silly: ['deal', 'build', 'read'] }[id];
    const states = [game.init()];
    walk(game, [2, 6], 5, (s) => states.push(s));
    for (const state of states) {
      const was = JSON.stringify(state);
      for (let i = 0; i < 1500; i++) {
        const move = { n: 2, seat: int(rng, 2), type: pick(rng, [...legal, 'x']), pool: any(), r: any(), card: any(), send: any(), use: any(), ids: any(), f: any(), who: any(), did: any(), where: any(), pic: any(), extra: 'x' };
        const next = game.reduce(state, move, data);
        if (next === state) continue;
        expect(JSON.parse(JSON.stringify(next))).toEqual(next);
        expect(JSON.stringify(next)).not.toContain('"extra"');
        if (move.type !== 'deal') expect(move.seat).toBe(game.turnOf(state));
      }
      expect(JSON.stringify(state)).toBe(was);
    }
  });
});

describe('Guess My Word', () => {
  it('she guesses first; the cards are the guesser\'s own words, the tray holds the word and tiles she was taught', () => {
    const taught = STAGES.map((s) => new Set(dictOf(data).tilesUpTo(s).map((x) => x.t)));
    for (const stages of [...STAGES.map((s) => [s, s]), ...PAIRS]) for (let seed = 0; seed < 30; seed++) {
      walk(guess, stages, seed, (s, turn) => {
        const g = guesserOf(s);
        expect(g).toBe(s.made.length % 2);
        if (!s.sent) {
          expect(turn).toBe(1 - g);
          expect(s.cards.length).toBe(stages[g] === 0 ? Math.min(3, Math.max(2, 4 - s.made.filter((m) => stageOf(m.w) === 0).length)) : 3);
          for (const [i, c] of s.cards.entries()) {
            expect(stageOf(c.w), c.w).toBeLessThanOrEqual(stages[g]);
            const tiles = c.t.split('-');
            expect(tiles.length).toBe(TRAY);
            const own = dictOf(data).tilesOf(c.w);
            for (const t of tiles) expect(own.includes(t) || taught[stages[g]].has(t), `${t} for ${c.w}`).toBe(true);
            const extra = tiles.slice();
            for (const t of own) extra.splice(extra.indexOf(t), 1);
            if (stages[g] > 0) expect(extra.filter((t) => own.some((x) => alike(x, t))), `${c.w}: ${tiles}`).toEqual([]);
            const { pics, own: mine } = cluesOf(s, data, i);
            expect(new Set(pics).size).toBe(6);
            expect(mine.length).toBe(4);
            expect(pics).not.toContain(pictureOf(data, c.w).pic);
          }
          return;
        }
        expect(turn).toBe(g);
        const { use } = guess.hint(s, turn, { data });
        expect(check(s, use, data)).toEqual({ ok: true });
        const seen = puzzle(s, data); // all that the guesser's screen is drawn from
        expect(Object.keys(seen).sort()).toEqual(['boxes', 'pics', 'tiles']);
        expect([...seen.tiles, ...seen.pics].filter((x) => x === s.cards[s.sent.card].w)).toEqual([]);
      });
    }
  });
  it('no word comes twice in a round, except at stage 0, where two cards are still a choice', () => {
    for (const stage of STAGES) for (let seed = 0; seed < ROUNDS; seed++) {
      const words = walk(guess, [stage, stage], seed, () => {}).state.made.map((x) => x.w);
      expect(new Set(words).size).toBe(WORDS); // the friend never takes a word that was guessed
    }
    const rng = createRng('picky'); // and whoever picks at random cannot either, from stage 1 up
    for (const stages of [[1, 1], [0, 6], [6, 6]]) for (let seed = 0; seed < ROUNDS; seed++) {
      const [a] = playPair(guess, { data, stages, seed, player: (g, s, seat, ctx) => (s.sent ? g.bot(s, seat, ctx) : { type: 'clue', card: int(rng, s.cards.length), send: [int(rng, 6)] }) });
      expect(new Set(a.state.made.map((x) => x.w)).size).toBe(WORDS);
    }
  });
  it('one to three clues, each once; another word, a short or a wrong fill is refused and told apart', () => {
    const m = createMatch(guess, { seed: 3, data, seats: [{ stage: 1 }, { stage: 1 }] });
    m.start();
    expect(m.turn).toBe(1);
    for (const send of [[], [0, 1, 2, 3], [0, 0], [6], [-1], 'x', null]) expect(m.play(1, { type: 'clue', card: 0, send })).toBe(null);
    expect(m.play(0, { type: 'clue', card: 0, send: [0] })).toBe(null);
    expect(m.play(1, { type: 'clue', card: 3, send: [0] })).toBe(null);
    const { pics } = cluesOf(m.state, data, 0);
    expect(m.play(1, { type: 'clue', card: 0, send: [4, 1].slice(0, SEND_MAX) })).toBeTruthy();
    expect(m.state.sent.pics).toEqual([pics[4], pics[1]]);
    const { use } = guess.hint(m.state, 0, { data });
    expect(m.play(0, { type: 'fill', use: use.slice().reverse() })).toBe(null);
    expect(m.play(0, { type: 'fill', use: use.slice(1) })).toBe(null);
    expect(m.play(0, { type: 'fill', use })).toBeTruthy();
    const s = { ...guess.init(), cards: [{ w: 'cat', t: 'c-a-t-r-p-o-g-d' }], sent: { card: 0, pics: [] } };
    expect(check(s, [3, 1, 2], data)).toEqual({ ok: false, why: 'other', right: [false, true, true] }); // rat
    expect(check(s, [6, 1, 7], data)).toEqual({ ok: false, why: 'some', right: [false, true, false] });
    expect(check(s, [1, 0, 4], data)).toMatchObject({ ok: false, why: 'none' });
    expect(check(s, [0, 1, 99], data)).toMatchObject({ ok: false, why: 'bad' });
  });
});

describe('Rhyme Ping-Pong', () => {
  it('exactly one card rhymes, every card can be read by both, and the wrong ones really do not rhyme', () => {
    const sound = new Map(data.rhymes.flatMap((f) => f.words.map((w) => [w, f.sound])));
    let alike = 0;
    let wrongs = 0;
    for (const stages of [...STAGES.map((s) => [s, s]), ...PAIRS]) for (let seed = 0; seed < ROUNDS; seed++) {
      const used = new Set();
      const runs = [];
      const m = walk(rhyme, stages, seed, (s) => {
        expect(s.cards.length).toBe(CARDS);
        expect(new Set(s.cards).size).toBe(CARDS);
        const right = s.cards.filter((w) => sound.get(w) === sound.get(s.ball));
        expect(right.length, `${s.ball}: ${s.cards}`).toBe(1);
        expect(s.cards.filter((_, i) => isRhyme(s, i))).toEqual(right);
        expect(right[0]).not.toBe(s.ball);
        const run = data.rhymes.filter((f) => s.plan[Math.floor(s.made.length / RUN)].ids.includes(f.id));
        const top = Math.max(...run.map((f) => f.s));
        for (const w of [s.ball, ...s.cards]) expect(stageOf(w), w).toBeLessThanOrEqual(Math.min(top, ...stages));
        const wrong = s.cards.filter((w) => w !== right[0]);
        for (const w of wrong) expect(nearSound(sound.get(w), sound.get(s.ball)), `${w} / ${s.ball}`).toBe(false);
        expect(new Set(wrong.map((w) => sound.get(w))).size).toBe(CARDS - 1);
        wrongs += 3;
        alike += wrong.filter((w) => w[0] === s.ball[0] || w[0] === right[0][0]).length;
        if (s.made.length % RUN === 0) { runs.push(sound.get(s.ball)); used.add(s.ball); }
        if (!(s.made.length % RUN === RUN - 1 && used.has(right[0]))) expect(used.has(right[0])).toBe(false);
        used.add(right[0]);
      });
      expect(new Set(runs).size).toBe(HITS / RUN);
      expect(m.state.made.map((x) => x.seat).join('')).toBe('01'.repeat(HITS / 2));
    }
    report(`rhyme: ${(100 * alike / wrongs).toFixed(0)}% of the wrong cards start like the ball or the rhyme`);
  });
  it('a word comes twice only in a rhyme with four words', () => {
    const size = new Map();
    for (const f of data.rhymes) size.set(f.sound, (size.get(f.sound) ?? 0) + f.words.length);
    for (const stage of STAGES) for (let seed = 0; seed < ROUNDS; seed++) {
      const { plan } = walk(rhyme, [stage, stage], seed, () => {}).state;
      for (const p of plan) if (new Set(p.words).size < RUN + 1) expect(p.words[0]).toBe(p.words[RUN]);
      for (const p of plan) if (stage >= 2 && size.get(p.sound) > 7) expect(new Set(p.words).size, p.words.join()).toBeGreaterThanOrEqual(RUN);
    }
  });
  it('the lit part of every word starts on a vowel and is how its family ends', () => {
    const odd = [];
    for (const f of data.rhymes) for (const w of f.words) {
      const end = w.slice(rimeAt(w, data));
      expect(end, w).toMatch(/^([aeiou]|y)/);
      odd.push(`${w.slice(0, w.length - end.length)}|${end}`);
    }
    report(odd.join(' '));
    for (const [w, end] of [['lake', 'ake'], ['bear', 'ear'], ['quack', 'ack'], ['balloon', 'oon'], ['spelling', 'elling'], ['sky', 'y'], ['four', 'our'], ['roar', 'oar'], ['go', 'o'], ['another', 'other']]) expect(w.slice(rimeAt(w, data)), w).toBe(end);
  });
  it('only the rhyme is taken, and the ball then carries it', () => {
    const m = createMatch(rhyme, { seed: 2, data, seats: [{ stage: 4 }, { stage: 4 }] });
    m.start();
    const { card } = rhyme.hint(m.state, 0, m.ctx(0));
    const w = m.state.cards[card];
    for (const c of [0, 1, 2, 3].filter((x) => x !== card)) expect(m.play(0, { type: 'hit', card: c })).toBe(null);
    expect(m.play(0, { type: 'hit', card })).toBeTruthy();
    expect(m.state.ball).toBe(w);
    expect(m.turn).toBe(1);
  });
});

describe('Silly Sentence Swap', () => {
  it('the friend builds first; one picture is the sentence, the others change one part and never look the same', () => {
    let two = 0;
    let rounds = 0;
    for (const stages of [...STAGES.map((s) => [s, s]), ...PAIRS]) for (let seed = 0; seed < ROUNDS; seed++) {
      const low = Math.min(...stages);
      const m = walk(silly, stages, seed, (s, turn) => {
        expect(builderOf(s)).toBe((s.made.length + 1) % 2);
        const pics = KINDS.flatMap((k) => s.racks[k].map((id) => partsOf(data)[k].get(id).pic));
        expect(new Set(pics).size).toBe(pics.length); // never a pan in a pan
        for (const k of KINDS) {
          expect(s.racks[k].length, `stage ${low} ${k}`).toBe(low === 0 && k === 'did' ? 1 : 3);
          for (const id of s.racks[k]) expect(partsOf(data)[k].get(id).s).toBeLessThanOrEqual(low);
        }
        if (!s.book) return expect(turn).toBe(builderOf(s));
        expect(turn).toBe(1 - builderOf(s));
        expect(s.book.pics.length).toBe(PICS);
        expect(s.book.pics.filter((_, i) => isSentence(s, i)).length).toBe(1);
        const changed = s.book.pics.filter((_, i) => !isSentence(s, i)).map((p) => {
          const diff = KINDS.filter((k) => p[k] !== s.book[k]);
          expect(diff.length).toBe(1);
          return diff[0];
        });
        for (const [i, p] of s.book.pics.entries()) {
          const here = partsIn(p, data);
          expect(new Set(KINDS.map((k) => here[k].pic)).size).toBe(3);
          for (const k of KINDS) expect(here[k].s).toBeLessThanOrEqual(low);
          for (const q of s.book.pics.slice(i + 1)) {
            const there = partsIn(q, data);
            expect(KINDS.some((k) => !tooAlike(k, here[k].pic, there[k].pic)), `${sentenceOf(p, data)} / ${sentenceOf(q, data)}`).toBe(true);
          }
        }
        rounds++;
        if (changed[0] !== changed[1]) two++;
        return undefined;
      });
      const { made } = m.state;
      expect(new Set(made.map((x) => x.w)).size).toBe(SENTENCES);
      for (const x of made) expect(x.w).toMatch(/^The [a-z ]+\.$/);
      if (low > 0) for (const k of KINDS) expect(new Set(made.map((x) => x[k])).size, `stage ${low} ${k}`).toBe(4);
    }
    report(`silly: the two other pictures change different parts in ${(100 * two / rounds).toFixed(0)}%`);
    expect(two / rounds).toBeGreaterThan(0.9);
  });
  it('a place on the rack for each part, or nothing happens', () => {
    const m = createMatch(silly, { seed: 1, data, seats: [{ stage: 0 }, { stage: 0 }] });
    m.start();
    expect(m.state.racks.did.length).toBe(1); // "sat" is all there is at stage 0
    for (const bad of [{ who: 0, did: 1, where: 0 }, { who: 3, did: 0, where: 0 }, { who: 0, where: 0 }, { who: '0', did: 0, where: 0 }]) expect(m.play(1, { type: 'build', ...bad })).toBe(null);
    expect(m.play(0, { type: 'build', who: 0, did: 0, where: 0 })).toBe(null);
    expect(m.play(1, { type: 'build', who: 0, did: 0, where: 0 })).toBeTruthy();
    const right = [0, 1, 2].find((i) => isSentence(m.state, i));
    for (const i of [0, 1, 2].filter((x) => x !== right)) expect(m.play(0, { type: 'read', pic: i })).toBe(null);
    expect(m.play(0, { type: 'read', pic: right })).toBeTruthy();
    expect(m.state.made[0]).toMatchObject({ seat: 1 });
  });
});
