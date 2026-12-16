// Game data for the play-together word games (PLAN T5.4a): builds src/gen/play.json from the hand-checkable sources in
// content/play/. Pure functions; scripts/content.mjs writes the file and fails the build on any problem returned here.
import fs from 'node:fs';
import path from 'node:path';
import { spellingTiles, isEmoji, EFFECTS } from './content-lib.mjs';
import { UndecodableWordError } from './tagger.mjs';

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
  for (const { word, tier } of parseWordFile(readText(path.join(playDir, 'plain.txt')))) add(word, tier, 'plain.txt');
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
export function buildWords({ playDir, tagger, names = [], items = [] }) {
  const block = loadBlocklist(playDir);
  const nameSet = new Set(names.map((n) => n.toLowerCase()));
  const cand = candidateWords(playDir);
  const fromContent = contentWords(items);
  const contentOnly = [];
  for (const w of fromContent) if (WORD_RE.test(w) && !cand.has(w)) { cand.set(w, { tier: 2, from: 'content' }); contentOnly.push(w); }
  const words = {};
  const tier = new Map();
  const dropped = [];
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
    const tiles = spellingTiles(word, graphemes);
    if (tiles.join('') !== word) { dropped.push({ word, why: 'tiles do not spell it', from: info.from }); continue; }
    words[word] = { s: r.stage, t: tiles.join('-') };
    tier.set(word, info.tier);
  }
  // An inflected form never reads earlier than the word it comes from ("giraffes" is not easier than "giraffe"; the
  // tagger reads a plural -s on a heart or override word as a plain consonant cluster).
  for (const [w, i] of cand) {
    const b = words[i.base];
    if (b && i.base !== w && words[w] && words[w].s < b.s) words[w].s = b.s;
  }
  const base = new Map([...cand].map(([w, i]) => [w, i.base]));
  return { words, tier, base, dropped, contentOnly: contentOnly.filter((w) => words[w]) };
}
