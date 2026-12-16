// What the games with shared material have in common: each seat deals the ids it can read and half of the dice (pure).
//
//   { ids: 'at.ap.an', f: 2 }     idList(list, seen): what she has not just had comes first, f = how many those are
//   readIds(ids, f)               -> { all: Set, old: Set }, or null when it is not such a list
//   isDice(r)                     one seat's half; diceOf(a, b) puts the two together
//   inOrder(rng, list, top, cost) the list, mostly the harder things first, but never the same order twice
import { int } from './rng.js';

const R = 2 ** 31;
const IDS_MAX = 900; // characters; a whole deal stays under 1 KB

export const rollDice = (rng) => int(rng, R);
export const isDice = (r) => Number.isInteger(r) && r >= 0 && r < R;
export const diceOf = (a, b) => (a ^ b) >>> 0;

export function idList(list, seen = []) {
  const fresh = list.filter((x) => !seen.includes(x.id));
  const old = list.filter((x) => seen.includes(x.id));
  return { ids: [...fresh, ...old].map((x) => x.id).join('.'), f: fresh.length };
}

export function readIds(ids, f) {
  if (typeof ids !== 'string' || ids.length > IDS_MAX || !Number.isInteger(f) || f < 0) return null;
  const all = ids.split('.');
  return { all: new Set(all), old: new Set(all.slice(f)) };
}

/** cost(x) pushes things back: 0 = as good as any. */
export function inOrder(rng, list, cost = () => 0) {
  const top = Math.max(0, ...list.map((x) => x.s));
  return list.map((x) => ({ x, key: rng() * (1 + 0.3 * (top - x.s)) + cost(x) })).sort((a, b) => a.key - b.key).map((k) => k.x);
}
