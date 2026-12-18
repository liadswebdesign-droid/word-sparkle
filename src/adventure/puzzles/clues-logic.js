// Which hollow tree is the way in? The trees and the clues as data, pure (no DOM): Clues.jsx draws them, the content build
// proves with them that exactly one tree fits and that no clue can be left out.
//
// A tree:  { color, tall?, on: ['bell', ...], n: { bug: 2 } }   the order in the list is the order on the screen
// A clue:  { text, rule }                                       text = what she reads, rule = the same thing as data
// A rule (an object with one key; a list of rules means all of them):
//   { color: 'red' }  { tall: true }  { on: 'bell' }  { end: true }     about the tree itself
//   { count: ['bug', 2] }                                              how many of a thing
//   { most: 'bug' }                                                    more than every other tree
//   { next: rule }  { left: rule }  { right: rule }                    the tree beside it / on its left / on its right
//   { before: rule }  { after: rule }                                  somewhere to the left / right of the one tree that fits
//   { steps: [2, rule] }                                               that many steps from the one tree that fits
//   { more: ['bug', rule] }  { less: [...] }  { same: [...] }          compared with the one tree that fits
//   { plus: ['bug', n, rule] }                                         n more than it has (n < 0: less)
//   { oneMore: ['bug', 'left' | 'right'] }                             one more than the tree on that side
//   { sameSize: rule }                                                 as tall as it (or as small)
//   { sameColor: 'left' | 'right' }                                    the tree on that side has its color
//   { not: rule }  { any: [rules] }  { one: [rules] }                  not / at least one / exactly one of them
export const COLORS = ['red', 'pink', 'white', 'green', 'yellow', 'black'];

const num = (t, thing) => t.n?.[thing] ?? 0;
const beside = (i, side) => (side === 'left' ? i - 1 : i + 1);

/** The index of the only tree a rule fits; a rule that points at "the tree with ..." must point at one. */
function theOne(trees, rule) {
  const hits = trees.flatMap((_, i) => (fits(trees, i, rule) ? [i] : []));
  if (hits.length !== 1) throw new Error(`${JSON.stringify(rule)} should point at one tree, not ${hits.length}`);
  return hits[0];
}

export function fits(trees, i, rule) {
  if (Array.isArray(rule)) return rule.every((r) => fits(trees, i, r));
  const t = trees[i];
  const [[kind, v]] = Object.entries(rule);
  const at = (k, r) => !!trees[k] && fits(trees, k, r);
  switch (kind) {
    case 'color': return t.color === v;
    case 'tall': return !!t.tall === v;
    case 'on': return t.on.includes(v);
    case 'end': return (i === 0 || i === trees.length - 1) === v;
    case 'count': return num(t, v[0]) === v[1];
    case 'most': return trees.every((x, k) => k === i || num(x, v) < num(t, v));
    case 'next': return at(i - 1, v) || at(i + 1, v);
    case 'left': return at(i - 1, v);
    case 'right': return at(i + 1, v);
    case 'before': return i < theOne(trees, v);
    case 'after': return i > theOne(trees, v);
    case 'steps': return Math.abs(i - theOne(trees, v[1])) === v[0];
    case 'more': return num(t, v[0]) > num(trees[theOne(trees, v[1])], v[0]);
    case 'less': return num(t, v[0]) < num(trees[theOne(trees, v[1])], v[0]);
    case 'same': return i !== theOne(trees, v[1]) && num(t, v[0]) === num(trees[theOne(trees, v[1])], v[0]);
    case 'plus': return num(t, v[0]) === num(trees[theOne(trees, v[2])], v[0]) + v[1];
    case 'oneMore': return !!trees[beside(i, v[1])] && num(t, v[0]) === num(trees[beside(i, v[1])], v[0]) + 1;
    case 'sameSize': return i !== theOne(trees, v) && !!t.tall === !!trees[theOne(trees, v)].tall;
    case 'sameColor': return trees[beside(i, v)]?.color === t.color;
    case 'not': return !fits(trees, i, v);
    case 'any': return v.some((r) => fits(trees, i, r));
    case 'one': return v.filter((r) => fits(trees, i, r)).length === 1;
    default: throw new Error(`unknown clue rule "${kind}"`);
  }
}

/** The trees that fit every clue (their indexes). A good puzzle leaves one. */
export const candidates = ({ trees, clues }) => trees.flatMap((_, i) => (clues.every((c) => fits(trees, i, c.rule)) ? [i] : []));

/** The clue that shows a tree is wrong: the first one it does not fit; -1 for the right tree. */
export const clueAgainst = ({ trees, clues }, i) => clues.findIndex((c) => !fits(trees, i, c.rule));

/** The trees one clue rules out. */
export const ruledOut = ({ trees, clues }, c) => trees.flatMap((_, i) => (fits(trees, i, clues[c].rule) ? [] : [i]));

/** The clue that helps most now: it rules out the most trees that have no leaf yet; -1 when every wrong tree has one. */
export function bestClue(puzzle, marks) {
  const gain = puzzle.clues.map((_, c) => ruledOut(puzzle, c).filter((i) => !marks[i]).length);
  const most = Math.max(...gain);
  return most > 0 ? gain.indexOf(most) : -1;
}

/** What is wrong with a puzzle, in words (the content build prints them); [] when it is good. */
export function cluesProblems(puzzle) {
  try {
    const found = candidates(puzzle);
    if (found.length !== 1) return [`${found.length} trees fit every clue (${found.join(', ') || 'none'}); it must be exactly one`];
    const spare = puzzle.clues.filter((c) => candidates({ ...puzzle, clues: puzzle.clues.filter((x) => x !== c) }).length === 1);
    return spare.map((c) => `the clue "${c.text}" is not needed: the others already leave one tree`);
  } catch (e) {
    return [e.message];
  }
}
