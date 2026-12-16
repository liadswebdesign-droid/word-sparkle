// Game data for the play-together word games (PLAN T5.4a): builds src/gen/play.json from the hand-checkable sources in
// content/play/. Pure functions; scripts/content.mjs writes the file and fails the build on any problem returned here.
import fs from 'node:fs';
import path from 'node:path';
import { spellingTiles, isEmoji, EFFECTS } from './content-lib.mjs';
import * as TAGGER from './tagger.mjs';
const { UndecodableWordError } = TAGGER;

export const STAGES = 12;
const WORD_RE = /^[a-z]{2,8}$/;
const ID_RE = /^[a-z0-9]+$/;

// ---- emoji: the girls' tablets show Emoji 13 or older, so nothing from Unicode 14 on ----
// Ranges of the emoji added in Emoji 14 (2021), 15 (2022), 15.1 and 16 (2024) and later, plus ZWJ sequences (the
// newest sequences are not on those tablets either).
const NEW_EMOJI = [
  [0x1f6d8, 0x1f6d8], [0x1f6dc, 0x1f6df], [0x1f7f0, 0x1f7f0], [0x1f979, 0x1f979], [0x1f9cc, 0x1f9cc],
  [0x1fa75, 0x1fa77], [0x1fa7b, 0x1fa7c], [0x1fa87, 0x1fa8f], [0x1faa9, 0x1faaf], [0x1fab7, 0x1fabf],
  [0x1fac3, 0x1facf], [0x1fad7, 0x1faff],
];
/** True when every character of an emoji string is old enough for Emoji 13 tablets (and it is a plain, single emoji). */
export function isOldEmoji(v) {
  if (v.includes('‍')) return false;
  for (const ch of v) {
    const cp = ch.codePointAt(0);
    if (NEW_EMOJI.some(([a, b]) => cp >= a && cp <= b)) return false;
  }
  return true;
}
export const okEmoji = (v) => isEmoji(v) && isOldEmoji(v);

// ---- word list sources ----
const readText = (file) => fs.readFileSync(file, 'utf8');
/** Parse a word file: `#` lines are comments, a line of `--` switches from the common tier (1) to the rest (2). */
export function parseWordFile(text) {
  const out = [];
  let tier = 1;
  for (const line of text.split('\n')) {
    const l = line.trim();
    if (!l || l.startsWith('#')) continue;
    if (l === '--') { tier = 2; continue; }
    for (const tok of l.split(/\s+/)) out.push({ word: tok.toLowerCase(), tier });
  }
  return out;
}

const isVowel = (c) => 'aeiou'.includes(c);
const endsConsY = (w) => /[^aeiou]y$/.test(w);
const DOUBLES = /^[^aeiou]*[aeiou][^aeiouwxy]$/; // one-syllable consonant-vowel-consonant: hop -> hopped
const ES_NOUNS = new Set(['potato', 'tomato', 'hero', 'echo']);

export function plural(w) {
  if (ES_NOUNS.has(w) || /(s|x|z|ch|sh)$/.test(w)) return w + 'es';
  if (endsConsY(w)) return w.slice(0, -1) + 'ies';
  return w + 's';
}
export function verbForms(w) {
  const s = /(s|x|z|ch|sh)$/.test(w) ? w + 'es' : endsConsY(w) ? w.slice(0, -1) + 'ies' : w + 's';
  let ed;
  let ing;
  if (w.endsWith('ie')) { ed = w + 'd'; ing = w.slice(0, -2) + 'ying'; }
  else if (w.endsWith('e')) { ed = w + 'd'; ing = /(ee|ye|oe)$/.test(w) ? w + 'ing' : w.slice(0, -1) + 'ing'; }
  else if (endsConsY(w)) { ed = w.slice(0, -1) + 'ied'; ing = w + 'ing'; }
  else if (DOUBLES.test(w)) { ed = w + w.slice(-1) + 'ed'; ing = w + w.slice(-1) + 'ing'; }
  else { ed = w + 'ed'; ing = w + 'ing'; }
  return [s, ed, ing];
}
export function adjForms(w) {
  if (w.endsWith('e')) return [w + 'r', w + 'st'];
  if (endsConsY(w)) { const b = w.slice(0, -1); return [b + 'ier', b + 'iest']; }
  if (DOUBLES.test(w)) return [w + w.slice(-1) + 'er', w + w.slice(-1) + 'est'];
  return [w + 'er', w + 'est'];
}

/**
 * The candidate words from content/play: base words and their regular forms, with the tier of the line they came from.
 * Returns Map word -> { tier, from } (from = the source file, for the error lines).
 */
export function candidateWords(playDir) {
  const cand = new Map();
  const add = (word, tier, from, base = word) => {
    const prev = cand.get(word);
    if (!prev || tier < prev.tier) cand.set(word, { tier, from: prev?.from ?? from, base: prev?.base ?? base });
  };
  for (const { word, tier } of parseWordFile(readText(path.join(playDir, 'nouns.txt')))) {
    add(word, tier, 'nouns.txt');
    add(plural(word), tier, 'nouns.txt', word);
  }
  for (const { word, tier } of parseWordFile(readText(path.join(playDir, 'verbs.txt')))) {
    add(word, tier, 'verbs.txt');
    for (const f of verbForms(word)) add(f, tier, 'verbs.txt', word);
  }
  for (const { word, tier } of parseWordFile(readText(path.join(playDir, 'adjs.txt')))) {
    add(word, tier, 'adjs.txt');
    for (const f of adjForms(word)) add(f, tier, 'adjs.txt', word);
  }
  for (const { word, tier } of parseWordFile(readText(path.join(playDir, 'plain.txt')))) { add(word, tier, 'plain.txt'); cand.get(word).listed = true; }
  // the dictionary sweep: ordinary words found by reading the system dictionary (see README); only the ones that read at
  // stage 4 or lower join the word list, the rest are accepted as "extra"
  for (const { word } of parseWordFile(readText(path.join(playDir, 'sweep-nouns.txt')))) {
    add(word, 2, 'sweep'); add(plural(word), 2, 'sweep', word);
  }
  for (const { word } of parseWordFile(readText(path.join(playDir, 'sweep-verbs.txt')))) {
    add(word, 2, 'sweep'); for (const f of verbForms(word)) add(f, 2, 'sweep', word);
  }
  for (const { word } of parseWordFile(readText(path.join(playDir, 'sweep-plain.txt')))) add(word, 2, 'sweep');
  return cand;
}

/** Every word of the existing reading content (real, heart and meaning items, never nonsense), lower case, a-z only. */
export function contentWords(items) {
  const out = new Set();
  const add = (w) => {
    const s = typeof w === 'string' ? w : w?.word;
    if (typeof s === 'string') out.add(s.toLowerCase());
  };
  const walk = (o) => {
    if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === 'object') {
      for (const [k, v] of Object.entries(o)) {
        if (k === 'words' && Array.isArray(v)) v.forEach(add);
        else if (k === 'choiceWords') v.forEach((a) => a.forEach(add));
        else walk(v);
      }
    }
  };
  for (const it of items) if (it.kind !== 'nonsense') walk(it);
  return out;
}

const readJson = (file) => JSON.parse(readText(file));
export const loadBlocklist = (playDir) => new Set(readJson(path.join(playDir, 'blocklist.json')).words.map((w) => w.toLowerCase()));

/** Fallback tile cut for a word the parser cannot segment: the fewest known tiles (a tile = a taught grapheme's letters). */
export function cutTiles(word, tagger) {
  const known = new Set();
  for (const st of tagger.stages) for (const g of st.graphemes) {
    const t = g.replace(/^-|-$/g, '');
    if (/^[a-z]+$/.test(t)) known.add(t);
    else if (/^[aeiou]_e$/.test(t)) { known.add(t[0]); known.add('e'); }
  }
  for (const c of 'abcdefghijklmnopqrstuvwxyz') known.add(c);
  const best = Array(word.length + 1).fill(null);
  best[0] = [];
  for (let i = 1; i <= word.length; i++) {
    for (let j = Math.max(0, i - 4); j < i; j++) {
      if (best[j] && known.has(word.slice(j, i)) && (!best[i] || best[j].length + 1 < best[i].length)) best[i] = [...best[j], word.slice(j, i)];
    }
  }
  return best[word.length];
}

/**
 * buildWords({ playDir, tagger, names, items }) -> { words, tier, dropped, contentOnly }
 * words: { word: { s, t } }; tier: Map word -> 1|2; dropped: [{word, why}] (untaggable); contentOnly: words that came in
 * only through the reading content (listed for review).
 */
/** Possible base words of a word: strip s/es/ed/ing/er/est/ly/ful/y with e-drop, doubling and y-to-i. */
export function baseCandidates(w) {
  const out = new Set();
  const add = (b) => { if (b.length >= 2 && b !== w) out.add(b); };
  const sufs = ['s', 'es', 'ed', 'ing', 'er', 'est', 'ly', 'ful', 'y', 'ier', 'iest', 'ies', 'ied', 'ily', 'ness', 'less'];
  for (const suf of sufs) {
    if (!w.endsWith(suf) || w.length - suf.length < 2) continue;
    const stem = w.slice(0, -suf.length);
    if (suf === 'es' && !/(s|x|z|ch|sh)$/.test(stem)) continue; // "stares" is stare + s, not star + es
    add(stem);
    if (['ed', 'ing', 'er', 'est', 'y'].includes(suf) && stem.length >= 3) add(stem + 'e'); // e-drop: baking -> bake
    if (['ed', 'ing', 'er', 'est', 'y'].includes(suf) && /(.)\1$/.test(stem)) add(stem.slice(0, -1)); // doubling: hopping -> hop
    if (['ier', 'iest', 'ies', 'ied', 'ily'].includes(suf)) add(stem + 'y'); // y-to-i: happier -> happy
  }
  if (w.endsWith('ying')) add(w.slice(0, -4) + 'ie');
  if (w.endsWith('ves')) { add(w.slice(0, -3) + 'f'); add(w.slice(0, -3) + 'fe'); }
  return out;
}
/** Pairs that only look like word + ending (the longer word is a different word); they keep their own stage. */
export const FALSE_PAIRS = new Set(['his', 'hiss', 'does', 'news', 'doing', 'forest', 'forests', 'early', 'earlier', 'earliest', 'weary', 'cower', 'cowers', 'cowered', 'cowering',
  'number', 'numbers', 'numbered', 'sewer', 'sewers', 'bully', 'bullies', 'army', 'story', 'forty', 'fury', 'drawer', 'drawers']);

/** Words from the dictionary sweep above this stage are accepted (extra) but not played. */
export const SWEEP_MAX_STAGE = 4;

export function buildWords({ playDir, tagger, names = [], items = [] }) {
  const block = loadBlocklist(playDir);
  const nameSet = new Set(names.map((n) => n.toLowerCase()));
  const cand = candidateWords(playDir);
  const fromContent = contentWords(items);
  const contentOnly = [];
  for (const w of fromContent) if (WORD_RE.test(w) && !cand.has(w)) { cand.set(w, { tier: 2, from: 'content' }); contentOnly.push(w); }
  const words = {};
  const units = {};
  const tier = new Map();
  const dropped = [];
  const sweepExtra = new Set();
  for (const [word, info] of [...cand].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (!WORD_RE.test(word)) { dropped.push({ word, why: 'not 2-8 letters a-z', from: info.from }); continue; }
    if (block.has(word) || nameSet.has(word)) continue;
    let r;
    try { r = tagger.stageOf(word); } catch (e) {
      if (!(e instanceof UndecodableWordError)) throw e;
      dropped.push({ word, why: 'the tagger cannot read it', from: info.from });
      continue;
    }
    let graphemes = r.graphemes;
    if (r.via === 'override') { // an override is one big grapheme; cut the word into tiles by decoding it without the override
      try { graphemes = tagger.stageOf(word, { nonsense: true }).graphemes; } catch (e) {
        if (!(e instanceof UndecodableWordError)) throw e;
        graphemes = cutTiles(word, tagger);
      }
    }
    const tiles = spellingTiles(word, graphemes).flatMap((t, i, a) => (t === 'q' && a[i + 1] === 'u' ? ['qu'] : t === 'u' && a[i - 1] === 'q' ? [] : [t])); // qu is one tile
    if (tiles.join('') !== word) { dropped.push({ word, why: 'tiles do not spell it', from: info.from }); continue; }
    if (info.from === 'sweep' && r.stage > SWEEP_MAX_STAGE) { sweepExtra.add(word); continue; }
    // the list has to stay under 6000: forms like "sparkled" of an uncommon word that reads at stage 8+ are accepted, not played
    if (info.tier === 2 && info.base !== word && !info.listed && r.stage >= 8 && info.from !== 'content' && !fromContent.has(word)) { sweepExtra.add(word); continue; }
    // r: 1 = known from the dictionary sweep alone (opt, gist): taken when she builds it, the friend's last choice
    words[word] = { s: r.stage, t: tiles.join('-'), ...(info.from === 'sweep' && !fromContent.has(word) ? { r: 1 } : {}) };
    units[word] = graphemes;
    tier.set(word, info.tier);
  }
  // An inflected or derived form never reads earlier than the word it comes from ("giraffes" is not easier than
  // "giraffe"; "flying" is not easier than "fly"): the stage is the higher of the two.
  for (let round = 0; round < 3; round++) {
    for (const w of Object.keys(words)) {
      for (const b of baseCandidates(w)) {
        if (FALSE_PAIRS.has(w) || !words[b]) continue;
        if (words[w].s < words[b].s) words[w].s = words[b].s;
      }
    }
  }
  const base = new Map([...cand].map(([w, i]) => [w, i.base]));
  // extra: real, harmless words a grown-up knows; accepted when built, never played, in no other list
  const extra = new Set(sweepExtra);
  for (const { word } of parseWordFile(readText(path.join(playDir, 'extra.txt')))) extra.add(word);
  for (const w of [...extra]) if (words[w] || block.has(w) || nameSet.has(w) || !WORD_RE.test(w)) extra.delete(w);
  return { words, tier, units, base, dropped, extra: [...extra].sort(), contentOnly: contentOnly.filter((w) => words[w]) };
}

// ---- shared helpers ----
const hash32 = (str) => {
  let h = 2166136261;
  for (const ch of str) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
};
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** A stable short id from a text: base-36 of its hash, probing on from the next hash when the id is taken. */
function stableId(text, len, used) {
  const mod = 36 ** len;
  let h = hash32(text);
  for (let i = 0; i < 5000; i++) {
    const id = (h % mod).toString(36).padStart(len, '0');
    if (!used.has(id) && /^[a-z0-9]+$/.test(id)) { used.add(id); return id; }
    h = hash32(String(h) + text);
  }
  throw new Error('no free id for ' + text);
}

// ---- tiles ----
/** The tiles a child has at a stage: every grapheme taught up to it, as the letters it is built from. */
export function tilesUpTo(stages, stage) {
  const out = new Set();
  for (const st of stages.slice(0, stage + 1)) for (const g of st.graphemes) {
    if (/^[aeiou]_e$/.test(g)) { out.add(g[0]); out.add('e'); continue; }
    const t = g.replace(/^-|-$/g, '');
    if (/^[a-z]+$/.test(t)) out.add(t);
  }
  return out;
}
/** A word is built by spelling: any cut of its letters into the given tiles, each tile used once. */
export function buildable(word, tiles) {
  const left = new Map();
  for (const t of tiles) left.set(t, (left.get(t) ?? 0) + 1);
  const lens = [...new Set(tiles.map((t) => t.length))];
  const go = (i) => {
    if (i === word.length) return true;
    for (const L of lens) {
      if (i + L > word.length) continue;
      const piece = word.slice(i, i + L);
      const n = left.get(piece) ?? 0;
      if (!n) continue;
      left.set(piece, n - 1);
      if (go(i + L)) { left.set(piece, n); return true; }
      left.set(piece, n);
    }
    return false;
  };
  return go(0);
}

// ---- gardens ----
export const GARDENS_PER_STAGE = 10;
const VOWEL_TILES = new Set(['a', 'e', 'i', 'o', 'u', 'ai', 'ay', 'ee', 'ea', 'ey', 'oa', 'ow', 'oe', 'ie', 'oo', 'ew', 'ui', 'ue', 'au', 'aw', 'oi', 'oy', 'ou', 'ar', 'or', 'er', 'ir', 'ur', 'ore', 'ire', 'ure']);
/**
 * Seven-tile sets for the Word Garden, from a fixed seed. For each stage up to 10 sets of tiles taught by then, each
 * building 8+ words of that stage or lower (common words count more); from stage 3 each also shows off what its stage
 * teaches (3+ buildable words use a grapheme first taught at that stage).
 */
export function buildGardens({ words, tier, units, stages, tagger, seed = 20261216 }) {
  const out = [];
  const used = new Set();
  const list = Object.keys(words);
  for (let stage = 0; stage < STAGES; stage++) {
    const pool = [...tilesUpTo(stages, stage)].filter((t) => t !== '');
    const fresh = new Set(stages[stage].graphemes.map((g) => g.replace(/^-|-$/g, '')).filter((t) => pool.includes(t)));
    const rng = mulberry32(seed + stage * 7919);
    const vowels = pool.filter((t) => VOWEL_TILES.has(t));
    const cons = pool.filter((t) => !VOWEL_TILES.has(t));
    const eligible = list.filter((w) => words[w].s <= stage);
    const mask = new Map(eligible.map((w) => [w, [...w].reduce((m, c) => m | (1 << (c.charCodeAt(0) - 97)), 0)]));
    const showWords = stage < 3 ? [] : eligible.filter((w) => units[w].some((g) => tagger.unitStage(g) === stage) && new Set(words[w].t.split('-')).size <= 6);
    const scored = new Map();
    const tries = stage === 0 ? 0 : 5000;
    const candidates = [];
    if (pool.length <= 8) { // stage 0: leave one tile out
      for (let i = 0; i < pool.length; i++) candidates.push(pool.filter((_, j) => j !== i));
    }
    const pick = (arr, n) => {
      const a = [...arr];
      const r = [];
      while (r.length < n && a.length) r.push(a.splice(Math.floor(rng() * a.length), 1)[0]);
      return r;
    };
    for (let k = 0; k < tries; k++) {
      const set = [];
      if (stage >= 3 && showWords.length && k % 2 === 0) { // seed with the tiles of a word that shows off this stage
        const w = showWords[Math.floor(rng() * showWords.length)];
        for (const t of new Set(words[w].t.split('-'))) if (pool.includes(t)) set.push(t);
        if (set.length > 6) continue;
      } else {
        const nv = 1 + Math.floor(rng() * 3); // 1 to 3 vowel tiles
        set.push(...pick(vowels, nv));
      }
      if (stage >= 3) { // include 1-3 tiles that this stage teaches
        const f = pick([...fresh], 1 + Math.floor(rng() * 3));
        for (const t of f) if (!set.includes(t) && set.length < 6) set.push(t);
      }
      while (set.length < 7) {
        const from = rng() < 0.35 ? vowels : cons;
        const t = from[Math.floor(rng() * from.length)];
        if (!set.includes(t)) set.push(t);
      }
      if (set.length === 7) candidates.push(set);
    }
    for (const set of candidates) {
      const key = [...set].sort().join(',');
      if (scored.has(key)) continue;
      let sm = 0;
      for (const c of set.join('')) sm |= 1 << (c.charCodeAt(0) - 97);
      let score = 0;
      let count = 0;
      let common = 0;
      let showing = 0;
      for (const w of eligible) {
        if (mask.get(w) & ~sm) continue;
        if (!buildable(w, set)) continue;
        count++;
        if (tier.get(w) === 1) { common++; score += 1; } else score += 0.4;
        if (units[w].some((g) => tagger.unitStage(g) === stage)) showing++;
      }
      if (count >= 8 && common >= 6) scored.set(key, { set: [...set].sort(), showing, score: score + (stage >= 3 ? showing * 0.5 : 0) });
    }
    // from stage 3 on, ask for 3+ words that use a grapheme this stage teaches; settle for fewer only where the stage
    // has too few such words to build (stage 10's suffixes), and then still prefer sets that have some
    let chosen = [];
    for (const need of stage < 3 ? [0] : [3, 2, 1, 0]) {
      const ranked = [...scored.values()].filter((c) => c.showing >= need)
        .sort((a, b) => b.score - a.score || (a.set.join() < b.set.join() ? -1 : 1));
      chosen = [];
      for (const c of ranked) {
        if (chosen.length >= GARDENS_PER_STAGE) break;
        if (chosen.some((o) => c.set.filter((t) => o.set.includes(t)).length > (pool.length <= 8 ? 6 : 5))) continue; // differ by 2+ tiles (1 at stage 0)
        chosen.push(c);
      }
      if (chosen.length >= 6) break;
    }
    for (const c of chosen) out.push({ id: stableId(`g${stage}:${c.set.join(',')}`, 3, used), s: stage, tiles: c.set });
  }
  return out;
}

// ---- pictures, rhymes, parts ----
export const MIN = {
  // stage 0 holds only a handful of words a child can name from one emoji (see content/play/README.md)
  pictures: { 0: 4, 1: 10, 2: 10, 3: 10, 4: 10, 5: 10, 6: 10, 7: 10, 8: 10, 9: 5, 10: 5, 11: 5 },
  rhymes: { 0: 4, 1: 5, 2: 5, 3: 5, 4: 5, 5: 5, 6: 5, 7: 5, 8: 5, 9: 3, 10: 3, 11: 3 },
  who: { 0: 4, 1: 6, 2: 4, 3: 4, 4: 4, 5: 4, 6: 4, 7: 4, 8: 4, 9: 2, 10: 2, 11: 2 },
  did: { 0: 1, 1: 5, 2: 4, 3: 4, 4: 4, 5: 4, 6: 4, 7: 4, 8: 4, 9: 2, 10: 2, 11: 2 },
  where: { 0: 4, 1: 6, 2: 4, 3: 4, 4: 4, 5: 4, 6: 4, 7: 4, 8: 4, 9: 2, 10: 2, 11: 2 },
};
export const MAX_RHYMES_PER_STAGE = 8;

const countBy = (list, key) => { const c = Array(STAGES).fill(0); for (const x of list) c[key(x)]++; return c; };

export function buildPictures({ playDir, words, errors }) {
  const list = readJson(path.join(playDir, 'pictures.json')).pictures;
  const seenW = new Set();
  const seenPic = new Map();
  const out = [];
  for (const p of list) {
    const at = `pictures.json: ${p?.w}`;
    if (!words[p?.w]) { errors.push(`${at}: word is not in the word list`); continue; }
    if (seenW.has(p.w)) errors.push(`${at}: listed twice`);
    seenW.add(p.w);
    if (!okEmoji(p.pic)) errors.push(`${at}: pic "${p.pic}" is not an emoji from Emoji 13 or older`);
    if (seenPic.has(p.pic)) errors.push(`${at}: pic ${p.pic} is also the picture of "${seenPic.get(p.pic)}"`);
    seenPic.set(p.pic, p.w);
    if (!(Array.isArray(p.clues) && p.clues.length === 4)) { errors.push(`${at}: needs exactly 4 clues`); continue; }
    for (const c of p.clues) if (!okEmoji(c)) errors.push(`${at}: clue "${c}" is not an emoji from Emoji 13 or older`);
    if (new Set(p.clues).size !== 4) errors.push(`${at}: a clue repeats`);
    if (p.clues.includes(p.pic)) errors.push(`${at}: a clue is the word's own picture`);
    out.push({ w: p.w, pic: p.pic, clues: p.clues });
  }
  const c = countBy(out, (p) => words[p.w].s);
  c.forEach((n, s) => { if (n < MIN.pictures[s]) errors.push(`pictures: stage ${s} has ${n}, needs ${MIN.pictures[s]}`); });
  return out;
}

export function buildRhymes({ playDir, words, errors }) {
  const list = readJson(path.join(playDir, 'rhymes.json')).families;
  const ids = new Set();
  const owner = new Map();
  const out = [];
  for (const f of list) {
    const at = `rhymes.json: ${f?.id}`;
    if (!(typeof f.id === 'string' && f.id.length >= 2 && f.id.length <= 4 && ID_RE.test(f.id))) errors.push(`${at}: id must be 2-4 characters a-z0-9`);
    if (ids.has(f.id)) errors.push(`${at}: id used twice`);
    ids.add(f.id);
    if (!(typeof f.sound === 'string' && /^[a-z]+$/.test(f.sound))) errors.push(`${at}: sound must be lower case letters`);
    if (!(Array.isArray(f.words) && f.words.length >= 4)) { errors.push(`${at}: needs 4 or more words`); continue; }
    if (new Set(f.words).size !== f.words.length) errors.push(`${at}: a word repeats`);
    let s = 0;
    for (const w of f.words) {
      if (!words[w]) { errors.push(`${at}: "${w}" is not in the word list`); continue; }
      if (owner.has(w)) errors.push(`${at}: "${w}" is also in family ${owner.get(w)}`);
      owner.set(w, f.id);
      s = Math.max(s, words[w].s);
    }
    out.push({ id: f.id, s, sound: f.sound, words: f.words });
  }
  const c = countBy(out, (f) => f.s);
  c.forEach((n, s) => {
    if (n < MIN.rhymes[s]) errors.push(`rhymes: stage ${s} has ${n} families, needs ${MIN.rhymes[s]}`);
    if (n > MAX_RHYMES_PER_STAGE) errors.push(`rhymes: stage ${s} has ${n} families, at most ${MAX_RHYMES_PER_STAGE}`);
  });
  return out;
}

export function buildParts({ playDir, tagger, words, errors }) {
  const src = readJson(path.join(playDir, 'parts.json'));
  const used = new Set();
  const out = { who: [], did: [], where: [] };
  for (const kind of ['who', 'did', 'where']) {
    const pics = new Map();
    const texts = new Set();
    for (const p of src[kind] ?? []) {
      const at = `parts.json ${kind}: "${p?.text}"`;
      let stage;
      try {
        stage = tagger.stageOfText(p.text).stage;
        // the word list has the final say (it lifts inflected forms to their base word's stage)
        for (const w of p.text.toLowerCase().split(' ')) if (words[w]) stage = Math.max(stage, words[w].s);
        for (const w of p.text.toLowerCase().split(' ')) if (w !== 'a' && !words[w]) errors.push(`${at}: "${w}" is not in the word list`);
      } catch (e) {
        if (!(e instanceof UndecodableWordError)) throw e;
        errors.push(`${at}: ${e.message}`);
        continue;
      }
      if (texts.has(p.text)) errors.push(`${at}: listed twice`);
      texts.add(p.text);
      if (!okEmoji(p.pic)) errors.push(`${at}: pic "${p.pic}" is not an emoji from Emoji 13 or older`);
      if (pics.has(p.pic)) errors.push(`${at}: pic ${p.pic} is also the picture of "${pics.get(p.pic)}"`);
      pics.set(p.pic, p.text);
      const part = { id: stableId(`${kind}:${p.text}`, 2, used), s: stage, text: p.text, pic: p.pic };
      if (kind === 'did') {
        if (!EFFECTS.includes(p.effect)) errors.push(`${at}: effect must be one of ${EFFECTS.join('|')}`);
        part.effect = p.effect;
      }
      out[kind].push(part);
    }
    const c = countBy(out[kind], (p) => p.s);
    c.forEach((n, s) => { if (n < MIN[kind][s]) errors.push(`parts ${kind}: stage ${s} has ${n}, needs ${MIN[kind][s]}`); });
  }
  return out;
}

/** The whole file. errors: human-readable lines; any error fails the build. */
export function buildPlay({ playDir, stages, overrides, names, items }) {
  const { createTagger } = TAGGER;
  const tagger = createTagger({ stages, overrides, names });
  const errors = [];
  const { words, tier, units, dropped, extra, contentOnly } = buildWords({ playDir, tagger, names, items });
  const n = Object.keys(words).length;
  if (n < 3500 || n > 6000) errors.push(`words: ${n} words, expected 3500-6000`);
  const pictures = buildPictures({ playDir, words, errors });
  const rhymes = buildRhymes({ playDir, words, errors });
  const gardens = buildGardens({ words, tier, units, stages, tagger });
  const parts = buildParts({ playDir, tagger, words, errors });
  const gc = countBy(gardens, (g) => g.s);
  gc.forEach((n, s) => { if (n < 1) errors.push(`gardens: none for stage ${s}`); });
  return { play: { v: 1, words, extra, pictures, rhymes, gardens, parts }, errors, notes: { dropped, contentOnly }, tier, units, tagger };
}
