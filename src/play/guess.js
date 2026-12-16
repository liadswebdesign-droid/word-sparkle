// Guess My Word: one picks a secret word and sends picture clues, the other builds it from letter tiles; after each word
// they swap (PLAN T5.4 SPEC). Four words a round, the first one guessed by seat 0. Played together, no points.
// Contract: match.js.
//
// Moves
//   { type: 'deal', pool: [{ w: 'ship', t: 'p-o-sh-...' }], r }   words the GUESSER of this seat can read and spell, each
//                                                                 with its eight letter tiles; r: half of the dice
//   { type: 'clue', card: 0..2, send: [0..5, ...] }               the chooser: which word, and 1-3 of its six pictures
//   { type: 'fill', use: [places of the tiles, in order] }        the guesser: only the right word is ever sent; a try that
//                                                                 does not work stays on her own tablet
// The state holds the secret word (cards + sent.card): a screen for the guesser must never draw it.
import { dictOf } from './dict.js';
import { diceOf, inOrder, isDice, rollDice } from './deals.js';
import { createRng, int, pick, shuffled } from './rng.js';

export const WORDS = 4;
export const TRAY = 8;
export const SEND_MAX = 3;
const POOL = 8;
const CARDS = 3;
const NONE = [];
/** Tiles that can say the same thing. Never in one tray, so that a sound has one tile. */
const ALIKE = ['c k ck ch', 'f ff ph', 's ss c ce se', 'z zz se s', 'l ll', 'j g ge dge', 'ch tch', 'w wh', 'n kn', 'r wr', 'm mb', 'ai ay a ea ey eigh', 'ee ea e ie y ey', 'oa ow o oe', 'igh ie i y', 'oi oy', 'ou ow', 'aw au a', 'er ir ur or', 'oo ew ue ui u', 'or ore oor', 'air are ear'].map((g) => g.split(' '));
export const alike = (a, b) => a === b || ALIKE.some((g) => g.includes(a) && g.includes(b));

const books = new WeakMap();
/** word -> { w, pic, clues, far: pictures that have nothing to do with it }. Built once per data object. */
function picturesOf(data) {
  if (!books.has(data)) {
    const list = data.pictures.map((p) => ({ ...p, all: new Set([p.pic, ...p.clues]) }));
    const touch = (a, b) => [...a.all].some((x) => b.all.has(x));
    const map = new Map(list.map((p) => {
      const kin = new Set(list.filter((q) => touch(p, q)).flatMap((q) => [...q.all])); // its own pictures, and their neighbours'
      const far = [...new Set(list.flatMap((q) => q.clues))].filter((x) => !kin.has(x));
      return [p.w, { w: p.w, pic: p.pic, clues: p.clues, far }];
    }));
    books.set(data, map);
  }
  return books.get(data);
}
export const pictureOf = (data, w) => picturesOf(data).get(w) ?? null;

const init = () => ({ dealt: [null, null], look: 0, cards: null, offered: [], sent: null, last: null, made: [] });
const over = (s) => s.made.length >= WORDS;
export const guesserOf = (s) => s.made.length % 2;
const turnOf = (s) => {
  if (!s.cards) return s.dealt[0] ? 1 : 0;
  if (over(s)) return null;
  return s.sent ? guesserOf(s) : 1 - guesserOf(s);
};

/** Eight tiles: the word's own, and others she has been taught that could not be mistaken for them by ear. */
function tray(w, { stage, rng, data }) {
  const dict = dictOf(data);
  const tiles = dict.tilesOf(w).slice();
  const others = shuffled(rng, dict.tilesUpTo(stage)).map((x) => ({ t: x.t, key: rng() / Math.sqrt(x.n) })).sort((a, b) => a.key - b.key);
  for (const strict of [true, false]) { // at stage 0 there are only eight letters: then any of them
    for (const { t } of others) if (tiles.length < TRAY && !tiles.some((x) => (strict ? alike(x, t) : x === t))) tiles.push(t);
  }
  while (tiles.length < TRAY) tiles.push(pick(rng, others).t);
  return shuffled(rng, tiles).join('-');
}

/** A word of one tile ("old", "ear") is no puzzle. */
const fits = (tiles) => tiles.length > 1 && tiles.length <= TRAY;

function deal(ctx) {
  const { stage, rng, data, seen = [] } = ctx;
  const dict = dictOf(data);
  const list = data.pictures.map((p) => ({ w: p.w, s: dict.stageOf(p.w) })).filter((x) => x.s <= stage && fits(dict.tilesOf(x.w)));
  const pool = inOrder(rng, list, (x) => (seen.includes(x.w) ? 20 : 0)).slice(0, POOL);
  return { pool: pool.map(({ w }) => ({ w, t: tray(w, ctx) })), r: rollDice(rng) };
}

const inside = (need, have) => {
  const left = have.slice();
  return need.every((t) => { const k = left.indexOf(t); if (k >= 0) left.splice(k, 1); return k >= 0; });
};
function poolOk(pool, data) {
  if (!Array.isArray(pool) || pool.length < 1 || pool.length > POOL) return false;
  return new Set(pool.map((x) => x?.w)).size === pool.length && pool.every((x) => {
    if (!x || typeof x.w !== 'string' || typeof x.t !== 'string' || !pictureOf(data, x.w)) return false;
    const tiles = x.t.split('-');
    return fits(dictOf(data).tilesOf(x.w)) && tiles.length === TRAY && tiles.every((t) => /^[a-z]{1,4}$/.test(t)) && inside(dictOf(data).tilesOf(x.w), tiles);
  });
}

/**
 * The next word's cards, from the guesser's own pool: first words nobody has seen this round, then ones that were offered
 * and not taken. A word already guessed comes back only where a choice would otherwise be no choice (four words at stage 0).
 */
function offer(s) {
  const pool = s.dealt[guesserOf(s)].pool;
  const made = (x) => s.made.some((m) => m.w === x.w);
  const fresh = pool.filter((x) => !made(x) && !s.offered.includes(x.w));
  const again = pool.filter((x) => !made(x) && s.offered.includes(x.w));
  const cards = [...fresh, ...again].slice(0, CARDS);
  for (const x of pool) if (cards.length < 2 && !cards.includes(x)) cards.push(x);
  return { ...s, cards, offered: [...new Set([...s.offered, ...cards.map((x) => x.w)])] };
}

/** The six pictures of a card: the word's own four and two that have nothing to do with it, mixed. own = places of the four. */
export function cluesOf(state, data, card) {
  const { w } = state.cards[card];
  const p = pictureOf(data, w);
  const rng = createRng(`${state.look}:${state.made.length}:${w}`);
  const pics = shuffled(rng, [...p.clues, ...shuffled(rng, p.far).slice(0, 2)]);
  return { pics, own: pics.map((x, i) => (p.clues.includes(x) ? i : -1)).filter((i) => i >= 0) };
}

function reduce(state, move, data) {
  const { seat, type } = move;
  if (type === 'deal') {
    if (state.dealt[seat] || !isDice(move.r) || !poolOk(move.pool, data)) return state;
    const dealt = state.dealt.map((d, i) => (i === seat ? { pool: move.pool.map(({ w, t }) => ({ w, t })), r: move.r } : d));
    const next = { ...state, dealt, last: { seat, type, words: NONE } };
    return dealt[0] && dealt[1] ? offer({ ...next, look: diceOf(dealt[0].r, dealt[1].r) }) : next;
  }
  if (!state.cards || turnOf(state) !== seat) return state;
  if (type === 'clue') {
    const { card, send } = move;
    if (!Number.isInteger(card) || !state.cards[card] || !Array.isArray(send) || send.length < 1 || send.length > SEND_MAX) return state;
    const { pics } = cluesOf(state, data, card);
    if (!send.every((i) => Number.isInteger(i) && i >= 0 && i < pics.length) || new Set(send).size !== send.length) return state;
    return { ...state, sent: { card, pics: send.map((i) => pics[i]) }, last: { seat, type, words: NONE } };
  }
  if (type !== 'fill' || !state.sent || !check(state, move.use, data).ok) return state;
  const { w, t } = state.cards[state.sent.card];
  const last = { seat, type, words: [w], w, tray: t, use: move.use.slice(), pics: state.sent.pics };
  const next = { ...state, sent: null, last, made: [...state.made, { w, seat }] };
  return over(next) ? next : offer(next);
}

/** What the guesser sees of the word: its eight tiles and how many boxes it has. */
export function puzzle(state, data) {
  if (!state.sent) return null;
  const { w, t } = state.cards[state.sent.card];
  return { tiles: t.split('-'), boxes: dictOf(data).tilesOf(w).length, pics: state.sent.pics };
}

/** { ok: true } or { ok: false, why: 'other' (a real word, not this one) | 'some' | 'none' | 'bad', right: [true, false, ...] }. */
export function check(state, use, data) {
  const bad = { ok: false, why: 'bad', right: NONE };
  if (!state.sent || !Array.isArray(use)) return bad;
  const { w, t } = state.cards[state.sent.card];
  const [tiles, need] = [t.split('-'), dictOf(data).tilesOf(w)];
  if (use.length !== need.length || new Set(use).size !== use.length || !use.every((i) => Number.isInteger(i) && i >= 0 && i < TRAY)) return bad;
  const laid = use.map((i) => tiles[i]);
  if (laid.join('') === w) return { ok: true };
  const right = laid.map((x, i) => x === need[i]);
  return { ok: false, why: dictOf(data).isWord(laid.join('')) ? 'other' : right.some(Boolean) ? 'some' : 'none', right };
}

/** The places of the word's tiles, in order. */
function answer(state, data) {
  const { w, t } = state.cards[state.sent.card];
  const left = t.split('-');
  return dictOf(data).tilesOf(w).map((x) => { const i = left.indexOf(x); left[i] = null; return i; });
}

/** Guessing: { use, w, first }. Choosing: { own: for each card, the places of its own four pictures }. */
function hint(state, seat, { data }) {
  if (state.sent) return { use: answer(state, data), w: state.cards[state.sent.card].w, first: dictOf(data).tilesOf(state.cards[state.sent.card].w)[0] };
  return { own: state.cards.map((_, i) => cluesOf(state, data, i).own) };
}

/** The friend picks a word that is new in this round and sends three good clues; guessing, it finds the word. */
function bot(state, seat, { rng, data }) {
  if (state.sent) return { type: 'fill', use: answer(state, data) };
  const fresh = state.cards.map((_, i) => i).filter((i) => !state.made.some((m) => m.w === state.cards[i].w));
  const card = fresh[int(rng, fresh.length)] ?? 0;
  return { type: 'clue', card, send: shuffled(rng, cluesOf(state, data, card).own).slice(0, SEND_MAX) };
}

export const guess = {
  id: 'guess', title: 'Guess My Word', team: true,
  init, deal, reduce, turnOf, over, bot, hint, used: (s) => s.offered.slice(),
};
