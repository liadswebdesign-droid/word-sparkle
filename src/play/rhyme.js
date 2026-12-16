// Rhyme Ping-Pong: the ball carries a word; tap the card that rhymes with it and the ball flies over, carrying that card's
// word (PLAN T5.4 SPEC). Twelve hits in turn, a new rhyme every four. Played together, no points. Contract: match.js.
//
// Moves
//   { type: 'deal', ids: 'at.ap.an', f, r }   the rhyme families this seat can read (deals.js)
//   { type: 'hit', card: 0..3 }               only the card that rhymes is ever sent; another tap stays on her own tablet
import { dictOf } from './dict.js';
import { diceOf, idList, inOrder, isDice, readIds, rollDice } from './deals.js';
import { createRng, shuffled } from './rng.js';

export const HITS = 12;
export const RUN = 4; // hits with one rhyme
export const CARDS = 4;
const NONE = [];

/** Words that sound the same: never both in one run ("sun" does not rhyme with "son", it is "son"). */
const SAME = ['sun son', 'one won', 'pair pear', 'stair stare', 'there their', 'wear where', 'wait weight', 'by buy'].map((x) => x.split(' '));
const sameWord = (a, b) => a === b || SAME.some((g) => g.includes(a) && g.includes(b));

/** Endings too near each other for a fair ear: never the ball's and a wrong card's. The first of a row is near all the others. */
const NEAR = ['at ad', 'ack ag', 'ick ig icking', 'ock og', 'uck ug ook', 'an ank', 'in ing inking', 'end ent', 'un ump unny', 'ump umping', 'ell elling', 'ill illing',
  'ame ane', 'ite ide', 'oh one old', 'ie ide ike ine ice ind ite ire', 'ine ind', 'ay ake ate ame ane ail', 'ee eep eet ear', 'oo oon ool', 'ow own out', 'ar ark art',
  'ore orn aw', 'aw ought ot', 'ot ought', 'ear air', 'ove other'].map((x) => x.split(' '));
export const nearSound = (a, b) => a === b || (a.endsWith('ing') && b.endsWith('ing')) || NEAR.some(([x, ...rest]) => (x === a && rest.includes(b)) || (x === b && rest.includes(a)));

const init = () => ({ dealt: [null, null], look: 0, plan: null, ball: null, cards: null, shown: [], last: null, made: [] });
const over = (s) => s.made.length >= HITS;
const turnOf = (s) => {
  if (!s.plan) return s.dealt[0] ? 1 : 0;
  return over(s) ? null : s.made.length % 2;
};

const deal = ({ stage, rng, data, seen }) => ({ ...idList(data.rhymes.filter((f) => f.s <= stage), seen), r: rollDice(rng) });

/** Families that sound alike are one rhyme: cap, map, snap. Only those with four different words to hear. */
function rhymesOf(families) {
  const by = new Map();
  for (const f of families) {
    const g = by.get(f.sound) ?? { sound: f.sound, s: 0, ids: [], words: [] };
    by.set(f.sound, { ...g, s: Math.max(g.s, f.s), ids: [...g.ids, f.id], words: [...new Set([...g.words, ...f.words])] });
  }
  return [...by.values()].filter((g) => unlike(g.words).length >= RUN);
}
const unlike = (words) => words.reduce((out, w) => (out.some((x) => sameWord(x, w)) ? out : [...out, w]), []);

/** Three rhymes both can read, the hardest of them last. Each: the word served and the four that answer it. */
function makePlan(dealt, look, data) {
  const [a, b] = dealt.map((d) => readIds(d.ids, d.f));
  const runs = HITS / RUN;
  let list = rhymesOf(data.rhymes.filter((f) => a.all.has(f.id) && b.all.has(f.id)));
  if (list.length < runs) list = rhymesOf(data.rhymes.slice().sort((x, y) => x.s - y.s)).slice(0, runs); // a deal that shares nothing: the first ones of all
  const rng = createRng(`${look}:plan`);
  return inOrder(rng, list, (g) => (g.ids.some((id) => a.old.has(id) || b.old.has(id)) ? 20 : 0)).slice(0, runs).sort((x, y) => x.s - y.s).map((g) => {
    const words = unlike(shuffled(rng, g.words)).slice(0, RUN + 1);
    if (words.length === RUN) words.push(words[0]); // a family of four: the first word comes home at the end
    return { sound: g.sound, s: g.s, ids: g.ids, words };
  }).map(({ sound, ids, words }) => ({ sound, ids, words }));
}

const likeness = (a, b) => (a[0] === b[0] ? 2 : 0) + (a.at(-1) === b.at(-1) ? 1 : 0) + (a.length === b.length ? 1 : 0) + [...a].filter((c, i) => b[i] === c).length;

/** The four cards of a hit: the rhyme and three that do not, as like the ball and the rhyme to look at as can be. */
function cardsFor(state, data) {
  const hit = state.made.length;
  const { sound, ids, words } = state.plan[Math.floor(hit / RUN)];
  const [ball, right] = words.slice(hit % RUN);
  const rng = createRng(`${state.look}:${hit}`);
  const stage = Math.max(...data.rhymes.filter((f) => ids.includes(f.id)).map((f) => f.s));
  const own = new Set(data.rhymes.filter((f) => nearSound(f.sound, sound)).flatMap((f) => f.words));
  const known = new Set([...state.plan.flatMap((p) => p.words), ...state.shown]);
  const others = data.rhymes.filter((f) => f.s <= stage && !nearSound(f.sound, sound)).flatMap((f) => f.words.filter((w) => !own.has(w) && dictOf(data).stageOf(w) <= stage).map((w) => ({ w, sound: f.sound })));
  const ranked = others.map((x) => ({ ...x, key: Math.max(likeness(x.w, ball), likeness(x.w, right)) + rng() * 2.5 - (known.has(x.w) ? 5 : 0) })).sort((x, y) => y.key - x.key);
  const wrong = [];
  for (const x of ranked) { // and no two of them rhyme with each other
    if (wrong.length < CARDS - 1 && !wrong.some((y) => y.sound === x.sound || y.w === x.w)) wrong.push(x);
  }
  return shuffled(rng, [right, ...wrong.map((x) => x.w)]);
}

/** The ball and the cards of the next hit. */
function serve(state, data) {
  if (over(state)) return { ...state, ball: null, cards: null };
  const hit = state.made.length;
  const cards = cardsFor(state, data);
  return { ...state, ball: state.plan[Math.floor(hit / RUN)].words[hit % RUN], cards, shown: [...new Set([...state.shown, ...cards])] };
}

const answer = (s) => s.plan[Math.floor(s.made.length / RUN)].words[(s.made.length % RUN) + 1];

function reduce(state, move, data) {
  const { seat, type } = move;
  if (type === 'deal') {
    if (state.dealt[seat] || !isDice(move.r) || !readIds(move.ids, move.f)) return state;
    const dealt = state.dealt.map((d, i) => (i === seat ? { ids: move.ids, f: move.f, r: move.r } : d));
    const next = { ...state, dealt, last: { seat, type, words: NONE } };
    if (!dealt[0] || !dealt[1]) return next;
    const look = diceOf(dealt[0].r, dealt[1].r);
    return serve({ ...next, look, plan: makePlan(dealt, look, data) }, data);
  }
  if (type !== 'hit' || !state.plan || turnOf(state) !== seat) return state;
  const { card } = move;
  if (!Number.isInteger(card) || state.cards[card] !== answer(state)) return state;
  const w = state.cards[card];
  const last = { seat, type, words: [w], card, cards: state.cards, from: state.ball };
  return serve({ ...state, last, made: [...state.made, { w, seat }] }, data);
}

export const isRhyme = (state, card) => !!state.cards && state.cards[card] === answer(state);
/** A hit is the first with its rhyme: the ball carries a word nobody has said yet. */
export const isNewRhyme = (state) => !!state.plan && !over(state) && state.made.length % RUN === 0;

/** Where the rhyming part of a word begins: "lake" -> 1. The longest ending from a vowel on that another word of its sound has. */
export function rimeAt(w, data) {
  const { sound } = data.rhymes.find((f) => f.words.includes(w)) ?? {};
  const mates = data.rhymes.filter((f) => f.sound === sound).flatMap((f) => f.words).filter((x) => x !== w);
  let at = 0;
  let vowel = false;
  const from = []; // where each vowel sound starts
  for (const t of dictOf(data).tilesOf(w)) {
    const was = vowel;
    vowel = /[aeiou]/.test(t.replace('qu', '')) || (t === 'y' && at > 0);
    if (vowel && !was) from.push(at);
    at += t.length;
  }
  return from.find((i) => mates.some((x) => x.endsWith(w.slice(i)))) ?? from.filter((i) => from.length === 1 || w.slice(i) !== 'e').at(-1) ?? 0;
}

const hint = (state, seat, { data }) => ({ card: state.cards.indexOf(answer(state)), w: state.ball, rime: rimeAt(state.ball, data) });
const bot = (state) => ({ type: 'hit', card: state.cards.indexOf(answer(state)) });

export const rhyme = {
  id: 'rhyme', title: 'Rhyme Ping-Pong', team: true,
  init, deal, reduce, turnOf, over, bot, hint, used: (s) => (s.plan ?? []).flatMap((p) => p.ids),
};
