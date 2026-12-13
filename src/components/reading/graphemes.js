// Letters -> grapheme spans for the reading UI: which letters light together when a word is sounded out (sh-i-p),
// which letters glow as the tricky part, and which letters share one scramble tile.
//
// The content build (scripts/tagger.mjs) gives every word of an item's `text` its graphemes (e.g. cake = c, a_e, k).
// alignGraphemes() maps those tokens back onto the word's letters. Words the build did not tag (choices, chain
// words, scramble answers, silly sentences) go through splitWord(), a greedy longest-match over the same grapheme
// list from content/stages.json, plus the vowel-consonant-e rule.
// shortcut: splitWord() is an approximation of the tagger (no suffix / prefix / syllable logic); when the content
// build tags every reading field, pass its graphemes and splitWord() becomes the fallback only.
import stagesData from '../../../content/stages.json';

const UNIT_STAGE = new Map();
for (const s of stagesData.stages) for (const g of s.graphemes) if (!UNIT_STAGE.has(g)) UNIT_STAGE.set(g, s.stage);

/** Stage at which a grapheme token is taught (undefined for unknown tokens). */
export const stageOfUnit = (g) => UNIT_STAGE.get(g);

const VOWELS = 'aeiou';
// Letter teams usable anywhere in a word, longest first ('tch' before 'ch' before 'c').
const TEAMS = [...UNIT_STAGE.keys()].filter((t) => /^[a-z]{2,}$/.test(t)).sort((a, b) => b.length - a.length);
// Final-syllable and suffix units, matched only at the end of a word with at least two letters before them.
const ENDINGS = [...UNIT_STAGE.keys()].filter((t) => /^-[a-z]+$/.test(t)).sort((a, b) => b.length - a.length);
// ce/ge/se/ve/ze are the word-final consonant + silent e units; they are not teams in mid-word ("seven").
const FINAL_E = new Set(['ce', 'ge', 'se', 've', 'ze']);

/**
 * splitWord('ship') -> [{ g: 'sh', idx: [0, 1] }, { g: 'i', idx: [2] }, { g: 'p', idx: [3] }]
 * splitWord('cake') -> [{ g: 'c', idx: [0] }, { g: 'a_e', idx: [1, 3] }, { g: 'k', idx: [2] }]
 * Non-letters (apostrophes, hyphens) become their own span with g = the character.
 */
export function splitWord(word) {
  const w = String(word).toLowerCase();
  const spans = [];
  let i = 0;
  while (i < w.length) {
    const ch = w[i];
    if (!/[a-z]/.test(ch)) {
      spans.push({ g: ch, idx: [i] });
      i++;
      continue;
    }
    const ending = ENDINGS.find((e) => w.endsWith(e.slice(1)) && i === w.length - (e.length - 1) && i >= 2);
    if (ending) {
      spans.push({ g: ending, idx: range(i, w.length) });
      break;
    }
    const team = TEAMS.find((t) => w.startsWith(t, i) && (!FINAL_E.has(t) || i + t.length === w.length));
    const t = team || ch;
    spans.push({ g: t, idx: range(i, i + t.length) });
    i += t.length;
  }
  return vce(w, spans);
}

// vowel + one consonant + final e  ->  the split digraph a_e (cake, kite, hope, cube); also before -s / -d (cakes).
function vce(w, spans) {
  for (let k = spans.length - 1; k >= 2; k--) {
    const e = spans[k];
    if (e.g !== 'e') continue;
    const after = spans.slice(k + 1).map((s) => s.g).join('');
    if (after && after !== 's' && after !== 'd') continue;
    const c = spans[k - 1];
    const v = spans[k - 2];
    const vIsShortVowel = v.g.length === 1 && VOWELS.includes(v.g);
    const cIsConsonant = /^[a-z]{1,2}$/.test(c.g) && !VOWELS.includes(c.g[0]) && c.g !== 'y' && c.g !== 'w' && c.g !== 'x';
    if (!vIsShortVowel || !cIsConsonant || (k >= 3 && VOWELS.includes(spans[k - 3].g))) continue;
    const merged = { g: `${v.g}_e`, idx: [...v.idx, ...e.idx] };
    return [...spans.slice(0, k - 2), merged, c, ...spans.slice(k + 1)];
  }
  return spans;
}

const range = (a, b) => Array.from({ length: b - a }, (_, n) => a + n);

/**
 * alignGraphemes('hopped', ['h', 'o', 'p', '-ed']) -> spans over the letters, or null when the tokens do not fit
 * (then use splitWord). Handles split digraphs, suffixes / prefixes / clitics written with '-' or "'", a doubled
 * consonant before a suffix, a dropped e (hoping) and y -> i (cried).
 */
export function alignGraphemes(word, graphemes) {
  if (!Array.isArray(graphemes) || !graphemes.length) return null;
  const w = String(word).toLowerCase();
  const spans = [];
  let i = 0;
  let pending = null; // a split digraph still waiting for its silent e
  for (const g of graphemes) {
    let t = g;
    if (g === 'y-vowel') t = 'y';
    else if (/^-[a-z]+$/.test(g)) t = g.slice(1);
    else if (/^[a-z]+-$/.test(g)) t = g.slice(0, -1);
    if (g === '-') {
      if (w[i] !== '-') return null;
      spans.push({ g: '-', idx: [i++] });
      continue;
    }
    if (/^[aeiou]_e$/.test(g)) {
      if (w[i] !== g[0]) return null;
      pending = { g, idx: [i++] };
      spans.push(pending);
      continue;
    }
    if (!w.startsWith(t, i)) {
      if (pending && w[i] === 'e' && w.startsWith(t, i + 1)) {
        pending.idx.push(i++);
        pending = null;
      } else if (i > 0 && w[i] === w[i - 1] && w.startsWith(t, i + 1) && spans.length) {
        spans[spans.length - 1].idx.push(i++); // doubling: hop + p + ed
      } else if (t.startsWith('y') && w[i] === 'i') {
        spans.push({ g, idx: [i] }); // y -> i (cry -> cried)
        i += 1;
        continue;
      } else return null;
      if (!w.startsWith(t, i)) return null;
    }
    spans.push({ g, idx: range(i, i + t.length) });
    i += t.length;
  }
  if (pending && w[i] === 'e' && pending.idx.length === 1) pending.idx.push(i++);
  if (i !== w.length) return null;
  return spans;
}

/** Spans for a word: the build's graphemes when they align, otherwise splitWord(). */
export function spansOf(word, graphemes) {
  return alignGraphemes(word, graphemes) ?? splitWord(word);
}

/** The highest-stage grapheme of the spans: the one that glows in the "look again" hint. */
export function trickyOf(spans) {
  let best = null;
  for (const s of spans) {
    const st = UNIT_STAGE.get(s.g);
    if (st !== undefined && (!best || st > best.stage)) best = { g: s.g, stage: st };
  }
  return best?.g ?? null;
}

/**
 * Contiguous letter runs of a word as tiles (a digraph shares one tile; a split digraph a_e gives two tiles, a and e,
 * that keep the same span id). -> [{ text, span }]
 */
export function tilesOf(word, graphemes) {
  const spans = spansOf(word, graphemes);
  const owner = [];
  spans.forEach((s, k) => s.idx.forEach((i) => (owner[i] = k)));
  const tiles = [];
  for (let i = 0; i < word.length; i++) {
    const last = tiles[tiles.length - 1];
    if (last && last.span === owner[i] && last.end === i) {
      last.text += word[i];
      last.end = i + 1;
    } else tiles.push({ text: word[i], span: owner[i], start: i, end: i + 1 });
  }
  return tiles;
}

/**
 * Tokens of a text for display: [{ pre, word, post, gap, wi }] where wi is the index among real words (or -1).
 * `___` (any run of 3+ underscores) is a gap token. Splits on whitespace like the tagger does.
 */
export function tokenize(text) {
  const out = [];
  let wi = 0;
  for (const tok of String(text).split(/\s+/).filter(Boolean)) {
    if (/^_{3,}/.test(tok.replace(/^[^A-Za-z0-9_]+/, ''))) {
      const m = tok.match(/^([^_]*)(_{3,})(.*)$/);
      out.push({ pre: m[1], word: '', post: m[3], gap: true, wi: -1 });
      continue;
    }
    const m = tok.match(/^([^A-Za-z0-9]*)(.*?)([^A-Za-z0-9]*)$/);
    if (!m[2]) {
      out.push({ pre: tok, word: '', post: '', gap: false, wi: -1 });
      continue;
    }
    out.push({ pre: m[1], word: m[2], post: m[3], gap: false, wi: wi++ });
  }
  return out;
}

/**
 * Words of a text with spans and tricky part: [{ text, via, stage, spans, tricky }], aligned with the build's
 * `words` (same order) when given.
 */
export function wordInfos(text, words) {
  const toks = tokenize(text).filter((t) => t.wi >= 0);
  return toks.map((t, k) => {
    const tagged = words?.[k] && words[k].word?.toLowerCase() === t.word.toLowerCase() ? words[k] : null;
    const spans = spansOf(t.word, tagged?.graphemes);
    return {
      text: t.word,
      via: tagged?.via ?? null,
      stage: tagged?.stage ?? null,
      spans,
      tricky: tagged?.tricky ?? trickyOf(spans),
    };
  });
}

/** Index of the word to sound out / glow in a sentence: the one with the hardest grapheme (or the given one). */
export function focusWord(infos, glow) {
  if (!infos.length) return -1;
  if (glow) {
    const k = infos.findIndex((w) => w.spans.some((s) => s.g === glow));
    if (k >= 0) return k;
  }
  let best = 0;
  let bestStage = -1;
  infos.forEach((w, k) => {
    if (w.via === 'heart' || w.via === 'name') return;
    const st = w.stage ?? stageOfUnit(w.tricky) ?? 0;
    if (st > bestStage || (st === bestStage && w.text.length > infos[best].text.length)) {
      best = k;
      bestStage = st;
    }
  });
  return best;
}
