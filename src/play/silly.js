// Silly Sentence Swap: one builds who + did + where, the other reads it and taps the picture of it out of three (PLAN T5.4
// SPEC). Four sentences a round, builder and reader swap; seat 1 builds the first. Played together, no points.
// Contract: match.js.
//
// Moves
//   { type: 'deal', who: 'id.id', did: 'id.id', where: 'id.id', f: [n, n, n], r }   the parts this seat can read (deals.js)
//   { type: 'build', who: 0..2, did: 0..2, where: 0..2 }                            places in the three racks
//   { type: 'read', pic: 0..2 }       only the picture of the sentence is ever sent; another tap stays on her own tablet
import { diceOf, idList, inOrder, isDice, readIds, rollDice } from './deals.js';
import { createRng, int, shuffled } from './rng.js';

export const SENTENCES = 4;
export const KINDS = ['who', 'did', 'where'];
export const RACK = 3;
export const PICS = 3;
const NONE = [];

/** Pictures too much like each other (or that mean the same) to choose between. */
const NEAR = {
  who: ['👨👩🧝👸🧙🕵️👶', '🐱🐯🦁🦊', '🐶🦊🐺', '🐀🐭🐰', '🐴🦄', '🐳🐟🦈', '🦆🐤🐧', '🐝🪰🐜🕷️', '🐼🐨', '🐑🐐🐄', '🐍🐉', '🐸🐢', '🐷🐭'],
  did: ['😴🛌', '🏃🚶💨🏁🚴', '🦘🐇', '😂🤣', '📢📣🗣️🎤', '🤗🫂🤝', '💃🩰🌀', '🧹🧼', '🍳🧁', '🚗🅿️', '👋👏', '🎲⚽', '⛏️🔧🛠️', '🍴🥤', '🥤🥛', '🍴🥪🍔', '🍰🧁🍳', '😂🤣🥳🤗', '🏊⛵⚓🎣'],
  where: ['🚌🚚🚗🚆🚜', '⛵🚢', '✈️🚀', '⛰️🪨', '🏞️🌊🏖️🌉', '🌲🌳🌴🏞️', '🏠🏫🏪🏰🛖⛺🎪', '🌧️☁️💧⛅', '🛒🧺', '🍳🍽️', '🌙⭐', '🧺👛', '🛣️🌉🏞️', '🎈🎉'],
};
const marks = (row) => row.replaceAll('️', '');
export const tooAlike = (kind, a, b) => a === b || NEAR[kind].some((row) => marks(row).includes(marks(a)) && marks(row).includes(marks(b)));

const parts = new WeakMap();
/** kind -> id -> part. */
export function partsOf(data) {
  if (!parts.has(data)) parts.set(data, Object.fromEntries(KINDS.map((k) => [k, new Map(data.parts[k].map((p) => [p.id, p]))])));
  return parts.get(data);
}
/** { who, did, where } of ids -> the three parts. */
export const partsIn = (book, data) => Object.fromEntries(KINDS.map((k) => [k, partsOf(data)[k].get(book[k])]));
export const sentenceOf = (book, data) => `${KINDS.map((k) => partsOf(data)[k].get(book[k]).text).join(' ')}.`;

const init = () => ({ dealt: [null, null], look: 0, racks: null, offered: NONE, book: null, last: null, made: [] });
const over = (s) => s.made.length >= SENTENCES;
export const builderOf = (s) => (s.made.length + 1) % 2;
const turnOf = (s) => {
  if (!s.racks) return s.dealt[0] ? 1 : 0;
  if (over(s)) return null;
  return s.book ? 1 - builderOf(s) : builderOf(s);
};

function deal({ stage, rng, data, seen = [] }) {
  const lists = KINDS.map((k) => idList(data.parts[k].filter((p) => p.s <= stage), seen.filter((x) => x.startsWith(`${k}:`)).map((x) => x.slice(k.length + 1))));
  return { ...Object.fromEntries(KINDS.map((k, i) => [k, lists[i].ids])), f: lists.map((l) => l.f), r: rollDice(rng) };
}

/** The parts both seats can read, kind by kind. */
function shared(state, data) {
  return Object.fromEntries(KINDS.map((k, i) => {
    const [a, b] = state.dealt.map((d) => readIds(d[k], d.f[i]));
    const list = data.parts[k].filter((p) => a.all.has(p.id) && b.all.has(p.id));
    const low = Math.min(...data.parts[k].map((p) => p.s));
    return [k, { list: list.length ? list : data.parts[k].filter((p) => p.s === low), old: (id) => a.old.has(id) || b.old.has(id) }];
  }));
}

/**
 * Three racks of up to three parts, no picture twice among all nine (so never a pan in a pan): the fullest of a few deals,
 * and of those the one with the fewest parts that were on a rack before.
 */
function rack(state, data) {
  const from = shared(state, data);
  const rng = createRng(`${state.look}:rack:${state.made.length}`);
  const cost = (k) => (p) => (state.made.some((m) => m[k] === p.id) ? 40 : 0) + (state.offered.includes(`${k}:${p.id}`) ? 10 : 0) + (from[k].old(p.id) ? 5 : 0);
  let best = null;
  for (let go = 0; go < 24 && !(best?.price === 0); go++) {
    const loose = [() => 1, () => 1, rng, () => 0][go >> 2] ?? (() => 0); // where there is little to choose from, the order must give a little
    const lists = Object.fromEntries(KINDS.map((k) => [k, inOrder(rng, from[k].list, (p) => cost(k)(p) * loose())]));
    const racks = { who: [], did: [], where: [] };
    const pics = new Set();
    let price = 0;
    for (let n = 0; n < RACK; n++) for (const k of ['who', 'where', 'did']) {
      const p = lists[k].find((x) => !pics.has(x.pic) && !racks[k].includes(x.id));
      if (!p) { price += 1000; continue; }
      racks[k].push(p.id);
      pics.add(p.pic);
      price += cost(k)(p);
    }
    if (!best || price < best.price) best = { price, racks };
  }
  const { racks } = best;
  return { ...state, racks, offered: [...new Set([...state.offered, ...KINDS.flatMap((k) => racks[k].map((id) => `${k}:${id}`))])] };
}

/** The sentence's picture and two others, each with one other part (two different parts where there is a choice). */
function pictures(state, book, data) {
  const from = shared(state, data);
  const rng = createRng(`${state.look}:pics:${state.made.length}`);
  const own = partsIn(book, data);
  const others = Object.fromEntries(KINDS.map((k) => [k, shuffled(rng, from[k].list).filter((p) => !tooAlike(k, p.pic, own[k].pic) && KINDS.every((j) => j === k || p.pic !== own[j].pic))]));
  const kinds = shuffled(rng, KINDS).filter((k) => others[k].length);
  const wrong = kinds.slice(0, PICS - 1).map((k) => ({ ...book, [k]: others[k][0].id }));
  for (const k of kinds) for (const p of others[k].slice(1)) {
    if (wrong.length < PICS - 1 && !wrong.some((x) => tooAlike(k, partsOf(data)[k].get(x[k]).pic, p.pic))) wrong.push({ ...book, [k]: p.id });
  }
  return shuffled(rng, [book, ...wrong]);
}

const same = (a, b) => KINDS.every((k) => a[k] === b[k]);

function reduce(state, move, data) {
  const { seat, type } = move;
  if (type === 'deal') {
    if (state.dealt[seat] || !isDice(move.r) || !Array.isArray(move.f) || move.f.length !== KINDS.length) return state;
    if (!KINDS.every((k, i) => readIds(move[k], move.f[i]))) return state;
    const mine = { who: move.who, did: move.did, where: move.where, f: move.f.slice(), r: move.r };
    const dealt = state.dealt.map((d, i) => (i === seat ? mine : d));
    const next = { ...state, dealt, last: { seat, type, words: NONE } };
    return dealt[0] && dealt[1] ? rack({ ...next, look: diceOf(dealt[0].r, dealt[1].r) }, data) : next;
  }
  if (!state.racks || turnOf(state) !== seat) return state;
  if (type === 'build') {
    if (!KINDS.every((k) => Number.isInteger(move[k]) && state.racks[k][move[k]])) return state;
    const book = Object.fromEntries(KINDS.map((k) => [k, state.racks[k][move[k]]]));
    return { ...state, book: { ...book, pics: pictures(state, book, data) }, last: { seat, type, words: NONE } };
  }
  if (type !== 'read' || !Number.isInteger(move.pic) || !state.book?.pics[move.pic] || !isSentence(state, move.pic)) return state;
  const { pics, who, did, where } = state.book;
  const w = sentenceOf(state.book, data);
  const next = { ...state, book: null, last: { seat, type, words: [w], pic: move.pic, pics }, made: [...state.made, { w, seat: builderOf(state), who, did, where }] };
  return over(next) ? next : rack(next, data);
}

/** Is picture i the sentence's? */
export const isSentence = (state, i) => !!state.book?.pics[i] && same(state.book, state.book.pics[i]);

const any = (state, rng) => Object.fromEntries(KINDS.map((k) => [k, int(rng, state.racks[k].length)]));

/** Reading: { pic }. Building: a place in each rack. */
function hint(state) {
  if (state.book) return { pic: state.book.pics.findIndex((_, i) => isSentence(state, i)) };
  return any(state, createRng(`${state.look}:hint:${state.made.length}`));
}
/** The friend reads it right; building, it takes the parts that were used least in this round. */
function bot(state, seat, { rng }) {
  if (state.book) return { type: 'read', pic: hint(state).pic };
  const used = (m) => KINDS.reduce((n, k) => n + state.made.filter((x) => x[k] === state.racks[k][m[k]]).length, 0);
  const tries = Array.from({ length: 12 }, () => any(state, rng)).sort((a, b) => used(a) - used(b));
  return { type: 'build', ...tries[0] };
}

export const silly = {
  id: 'silly', title: 'Silly Sentence Swap', team: true,
  init, deal, reduce, turnOf, over, bot, hint,
  used: (s) => s.made.flatMap((m) => KINDS.map((k) => `${k}:${m[k]}`)),
};
