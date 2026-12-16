// Word Garden: seven shared letter tiles; in turn each makes a new word, and every word grows a flower (PLAN T5.4 SPEC).
// Eight flowers and the garden is in bloom. Played together, no points. Contract: match.js.
//
// Moves
//   { type: 'deal', ids: [garden ids this seat can read], r: 0..2^31 }   r: this seat's half of the dice
//   { type: 'grow', use: [places of the tiles, in order] }               "ship" from places [2, 0, 4]
import { dictOf } from './dict.js';
import { int } from './rng.js';

export const FLOWERS = 8;
export const TILES = 7;
const IDS_MAX = 130; // keeps the deal under 1 KB
const NONE = [];

const init = () => ({ dealt: [null, null], id: null, tiles: null, look: 0, last: null, made: [] });
const over = (s) => s.made.length >= FLOWERS;
const turnOf = (s) => {
  if (!s.tiles) return s.dealt[0] ? 1 : 0;
  return over(s) ? null : s.made.length % 2;
};

/** The gardens she can read, without the ones she has just had. A very long list is thinned evenly over the stages. */
function deal({ stage, rng, data, seen = [] }) {
  const mine = data.gardens.filter((g) => g.s <= stage);
  const fresh = mine.filter((g) => !seen.includes(g.id));
  const list = fresh.length >= 3 ? fresh : mine;
  const each = Math.floor(IDS_MAX / (stage + 1));
  const nth = new Map();
  const kept = list.length <= IDS_MAX ? list : list.filter((g) => {
    nth.set(g.s, (nth.get(g.s) ?? 0) + 1);
    return nth.get(g.s) <= each;
  });
  return { ids: kept.map((g) => g.id), r: int(rng, 2 ** 31) };
}

/** One both can read: among the hardest six (all of the hardest stage if it has more). The easiest garden if none is shared. */
function choose(data, [a, b], dice) {
  const shared = data.gardens.filter((g) => a.includes(g.id) && b.includes(g.id)).sort((x, y) => y.s - x.s || (x.id < y.id ? -1 : 1));
  if (!shared.length) return data.gardens.reduce((best, g) => (g.s < best.s ? g : best));
  const top = shared.filter((g, i) => i < 6 || g.s === shared[0].s);
  return top[dice % top.length];
}

function reduce(state, move, data) {
  const { seat, type } = move;
  if (type === 'deal') {
    if (state.dealt[seat] || !Array.isArray(move.ids) || !move.ids.every((x) => typeof x === 'string')) return state;
    if (!Number.isInteger(move.r) || move.r < 0 || move.r >= 2 ** 31) return state;
    const dealt = state.dealt.map((d, i) => (i === seat ? { ids: move.ids.slice(), r: move.r } : d));
    const next = { ...state, dealt, last: { seat, type, words: NONE } };
    if (!dealt[0] || !dealt[1]) return next;
    const look = (dealt[0].r ^ dealt[1].r) >>> 0;
    const g = choose(data, dealt.map((d) => d.ids), look);
    return { ...next, id: g.id, tiles: g.tiles.slice(), look };
  }
  if (type !== 'grow' || !state.tiles || turnOf(state) !== seat) return state;
  const { use } = move;
  if (!Array.isArray(use) || use.length < 1 || use.length > TILES) return state;
  if (!use.every((i) => Number.isInteger(i) && i >= 0 && i < TILES) || new Set(use).size !== use.length) return state;
  const w = use.map((i) => state.tiles[i]).join('');
  if (check(state, w, data) !== 'ok') return state;
  return { ...state, last: { seat, type, words: [w] }, made: [...state.made, { w, seat }] };
}

/** 'ok' | 'word' (not known) | 'again' (that flower is already there). */
export function check(state, w, data) {
  if (!dictOf(data).isWord(w)) return 'word';
  return state.made.some((x) => x.w === w) ? 'again' : 'ok';
}

/** The words still to find, easiest first. A garden's own stage counts too, so there is always one left. */
function left(state, { stage, data }) {
  const own = data.gardens.find((g) => g.id === state.id)?.s ?? 0;
  return dictOf(data).buildable(state.tiles, Math.max(stage, own)).filter((x) => !state.made.some((m) => m.w === x.w));
}

/** Of the words left, the everyday ones; all of them once those are used up. */
function everyday(words, ctx) {
  const plain = words.filter((x) => !dictOf(ctx.data).isRare(x.w));
  return plain.length ? plain : words;
}

/** { use, w }: an easy one for her, a word of three letters or more if there is one. */
function hint(state, seat, ctx) {
  const words = everyday(left(state, ctx), ctx);
  const x = words.find((y) => y.w.length > 2) ?? words[0];
  return x ? { use: x.use, w: x.w } : null;
}

/** The friend takes one of the harder words and leaves her the easy ones. */
function bot(state, seat, ctx) {
  const words = everyday(left(state, ctx), ctx);
  const hard = words.slice(Math.floor(words.length * 0.6));
  return { type: 'grow', use: hard[int(ctx.rng, hard.length)].use };
}

export const garden = {
  id: 'garden', title: 'Word Garden', team: true,
  init, deal, reduce, turnOf, over, bot, hint, used: (s) => (s.id ? [s.id] : []),
};
