// The known words, ready to search (pure). Built once per data object.
//
//   const dict = dictOf(data);              // cached createDict(data)
//   dict.isWord('ship')                     // she may build it: a known word of any stage, or one of data.extra
//   dict.stageOf('ship')                    // 3, or undefined
//   dict.isRare('opt')                     // true: few children say it
//   dict.wordsUpTo(3)                       // ['am', 'an', ...] easiest first
//   dict.tilesUpTo(3)                       // [{ t: 'sh', n: 14, s: 3 }, ...] how often each tile is used, where it is taught
//   dict.buildable(['sh','i','p'], 3)       // [{ w: 'ship', s: 3, use: [0, 1, 2] }, ...] words made from those tiles
//   dict.root / dict.step(node, 'sh')       // the letter tree, for the board's move finder
//
// A word is matched by its letters, however the tiles cut it: s+h+i+p and sh+i+p are both "ship".
// data.extra = real words taken when SHE builds them. They have no stage and no tiles, so they are in isWord alone: never
// in the tree, so never played or hinted by the friend, nor counted by "a rack always has a word".
import stagesJson from '../../content/stages.json';

const TAUGHT = new Map(stagesJson.stages.flatMap((s) => s.graphemes.map((g) => [g, s.stage])));
export const MAX_STAGE = stagesJson.stages.length - 1;
const NEVER = 99;
const A = 97;

/** Tree node: c = children by letter, s = the stage of the word that ends here, m = the lowest stage at or below it. */
const node = () => ({ c: [], s: NEVER, m: NEVER });

export function step(from, letters) {
  let n = from;
  for (let i = 0; n && i < letters.length; i++) n = n.c[letters.charCodeAt(i) - A];
  return n;
}

export function createDict(data) {
  const words = new Map(Object.entries(data.words));
  const extra = new Set(data.extra ?? []);
  const root = node();
  for (const [w, { s }] of words) {
    let n = root;
    n.m = Math.min(n.m, s);
    for (let i = 0; i < w.length; i++) {
      n = n.c[w.charCodeAt(i) - A] ??= node();
      n.m = Math.min(n.m, s);
    }
    n.s = s;
  }
  const byStage = [...words].map(([w, d]) => ({ w, s: d.s, tiles: d.t.split('-') })).sort((a, b) => a.s - b.s || (a.w < b.w ? -1 : 1));
  const cache = new Map();
  const cached = (key, make) => {
    if (!cache.has(key)) cache.set(key, make());
    return cache.get(key);
  };

  /** Words at or below the stage with their tiles. */
  const entriesUpTo = (stage) => cached(`e${stage}`, () => byStage.filter((x) => x.s <= stage));

  /**
   * The tiles of those words, only single letters and letter teams she has been taught: a word learned by heart early on
   * ("you") may hold a letter team from much later (ou), which never becomes a tile of hers.
   */
  const tilesUpTo = (stage) => cached(`t${stage}`, () => {
    const n = new Map();
    for (const e of entriesUpTo(stage)) for (const t of e.tiles) n.set(t, (n.get(t) ?? 0) + 1);
    return [...n].map(([t, count]) => ({ t, n: count, s: TAUGHT.get(t) ?? (t.length > 1 ? NEVER : 0) })).filter((x) => x.s <= stage);
  });

  function buildable(tiles, stage = MAX_STAGE) {
    const found = new Map();
    const used = tiles.map(() => false);
    const use = [];
    const walk = (n) => {
      if (n.s <= stage && use.length > 1) {
        const w = use.map((i) => tiles[i]).join('');
        if (!found.has(w)) found.set(w, { w, s: n.s, use: use.slice() });
      }
      const tried = new Set();
      for (let i = 0; i < tiles.length; i++) {
        if (used[i] || tried.has(tiles[i])) continue;
        tried.add(tiles[i]);
        const next = step(n, tiles[i]);
        if (!next || next.m > stage) continue;
        used[i] = true;
        use.push(i);
        walk(next);
        use.pop();
        used[i] = false;
      }
    };
    walk(root);
    return [...found.values()].sort((a, b) => a.s - b.s || a.w.length - b.w.length || (a.w < b.w ? -1 : 1));
  }

  /** Where each taught tile leads from a tree node: [{ r: its place in tilesUpTo(stage), t, next }]. Kept on the node. */
  function branches(n, stage) {
    n.b ??= [];
    return (n.b[stage] ??= tilesUpTo(stage).map((e, r) => ({ r, t: e.t, next: step(n, e.t) })).filter((x) => x.next && x.next.m <= stage));
  }

  return {
    root, step, branches, buildable, tilesUpTo, entriesUpTo,
    isWord: (w) => words.has(w) || extra.has(w),
    stageOf: (w) => words.get(w)?.s,
    isRare: (w) => words.get(w)?.r === 1, // a word few children say (opt, gist): the friend and the hints take it last
    tilesOf: (w) => words.get(w)?.t.split('-') ?? [...w],
    wordsUpTo: (stage) => cached(`w${stage}`, () => entriesUpTo(stage).map((x) => x.w)),
  };
}

const dicts = new WeakMap();
/** The dictionary of a data object, built on first use. */
export function dictOf(data) {
  if (!dicts.has(data)) dicts.set(data, createDict(data));
  return dicts.get(data);
}
