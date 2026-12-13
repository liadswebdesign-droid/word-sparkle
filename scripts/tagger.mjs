// Decodability tagger (PLAN T3.1). stageOf(word) gives the earliest stage (0-11, content/stages.json) at which a
// child can read the word: decoded from graphemes taught by then, or a heart word introduced by then.
// Spelling only: the tagger cannot hear that "down" is ow /ou/, so words whose spelling reads earlier than their sound
// are pinned in content/word-overrides.json. A word with no reading at any stage throws UndecodableWordError; nothing
// ever defaults to stage 0.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export class UndecodableWordError extends Error {
  constructor(message, words = []) {
    super(message);
    this.name = 'UndecodableWordError';
    this.words = words; // [{ word, reason }]
  }
}

// ---- Units the parser knows. Every token here must be declared in stages.json and vice versa (checked at load). ----
const VOWELS = 'aeiou';
const isVowel = (ch) => !!ch && ch.length === 1 && VOWELS.includes(ch); // ''.includes('') is true: guard it
const isCons = (ch) => !!ch && /^[a-z]$/.test(ch) && !isVowel(ch);
const ONSET = ['b', 'c', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'm', 'n', 'p', 'r', 's', 't', 'v', 'w', 'x', 'y', 'z',
  'sh', 'ch', 'th', 'wh', 'ph', 'qu', 'kn', 'wr', 'gn', 'gh'];
// r is never a coda (after a vowel it is r-controlled); h j q v w y are never codas either ("have" uses the ve unit).
const CODA = ['b', 'c', 'd', 'f', 'g', 'k', 'l', 'm', 'n', 'p', 's', 't', 'x', 'z',
  'sh', 'ch', 'th', 'ph', 'ck', 'ng', 'nk', 'tch', 'dge', 'ff', 'll', 'ss', 'zz', 'mb', 'gn'];
const KEEP_CODA = new Set(['ck', 'tch', 'x', 'ng', 'nk', 'ff', 'll', 'ss', 'zz']);
const SHORT_ONLY_CODA = new Set(['ck', 'ng', 'nk', 'tch', 'dge', 'ff', 'll', 'ss', 'zz']); // only right after a short vowel
const FINAL_E = ['ce', 'ge', 'se', 've', 'ze']; // word-final consonant + silent e
const TEAMS = ['ai', 'ay', 'ee', 'ea', 'ey', 'oa', 'ow', 'oe', 'ie', 'igh', 'oo', 'ew', 'ui', 'ue', 'au', 'aw', 'augh',
  'oi', 'oy', 'ou', 'our', 'ar', 'or', 'er', 'ir', 'ur', 'ore', 'ire', 'ure', 'are', 'air', 'ear', 'eer', 'eigh', 'ei', 'ough'];
const CLOSED_E_UNITS = new Set(['ore', 'ire', 'ure', 'are']); // vowel + r + silent e: nothing may follow in the syllable
const SPLIT = { a: 'a_e', e: 'e_e', i: 'i_e', o: 'o_e', u: 'u_e' };
const VCE_INNER = ['b', 'c', 'd', 'f', 'g', 'k', 'l', 'm', 'n', 'p', 's', 't', 'v', 'z', 'th']; // bathe; no VCe has sh/ch/ph
const RIMES = ['ild', 'ind', 'old', 'olt']; // long VCC: i+ld/nd and o+ld/lt are always read long
const FINAL_SYLLABLES = ['tion', 'sion', 'ture'];
const LE_ONSETS = new Set(['b', 'c', 'd', 'f', 'g', 'k', 'p', 's', 't', 'z']);
const SUFFIXES = ['-s', '-es', '-ed', '-ing', '-er', '-est', '-ly', '-less', '-ful', '-or', '-ist', '-ish', '-y', '-ness',
  '-ment', '-able', '-ible'];
const PREFIXES = ['un-', 'pre-', 're-', 'dis-', 'uni-', 'bi-', 'tri-'];
const CLITICS = ["'s", "n't", "'m", "'ll", "'re", "'ve", "'d"];
// A multi-letter unit may not be split into two units ("ship" is never s-h-i-p, "sing" never s-i-n-g).
const MULTI = [...new Set([...ONSET, ...CODA, ...FINAL_E])].filter((t) => t.length > 1);
// Digraphs that may not be split across a syllable boundary either ("wishes" is wish-es, not wis-hes).
const NO_CROSS_SPLIT = ['sh', 'ch', 'th', 'wh', 'ph', 'gh', 'ck'];
const FEATURES = ['clusters', 'multisyllable', 'open-syllable', 'doubling', 'drop-e', 'y-to-i', 'soft-c'];

const PARSER_TOKENS = new Set([...ONSET, ...CODA, ...FINAL_E, ...TEAMS, ...Object.values(SPLIT), ...RIMES, 'y-vowel',
  '-le', ...FINAL_SYLLABLES.map((s) => '-' + s), ...SUFFIXES, ...PREFIXES, ...CLITICS, ...VOWELS]);

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (rel) => JSON.parse(readFileSync(path.join(APP, rel), 'utf8'));

/** Default content: content/stages.json, word-overrides.json, names.json. */
export function loadContentData() {
  return {
    stages: readJson('content/stages.json').stages,
    overrides: readJson('content/word-overrides.json').overrides,
    names: readJson('content/names.json').names,
  };
}

/** Build a tagger over explicit data (tests pass their own). Throws at once if the data and the parser disagree. */
export function createTagger({ stages, overrides = [], names = [] }) {
  const unitStage = new Map();
  const featureStage = new Map();
  const heart = new Map();
  const problems = [];
  stages.forEach((s, idx) => {
    if (s.stage !== idx) problems.push(`stages[${idx}] has stage ${s.stage}; stages must be listed 0..11 in order`);
    for (const g of s.graphemes) {
      if (unitStage.has(g)) problems.push(`grapheme "${g}" declared twice`);
      unitStage.set(g, s.stage);
    }
    for (const f of s.features) {
      if (featureStage.has(f)) problems.push(`feature "${f}" declared twice`);
      featureStage.set(f, s.stage);
    }
    for (const h of s.heart) {
      const w = h.toLowerCase();
      if (heart.has(w)) problems.push(`heart word "${h}" listed at stages ${heart.get(w)} and ${s.stage}`);
      heart.set(w, s.stage);
    }
  });
  for (const t of PARSER_TOKENS) if (!unitStage.has(t)) problems.push(`parser unit "${t}" is not declared in stages.json`);
  for (const t of unitStage.keys()) if (!PARSER_TOKENS.has(t)) problems.push(`stages.json unit "${t}" is unknown to the parser`);
  for (const f of FEATURES) if (!featureStage.has(f)) problems.push(`feature "${f}" is not declared in stages.json`);
  for (const f of featureStage.keys()) if (!FEATURES.includes(f)) problems.push(`stages.json feature "${f}" is unknown`);

  const override = new Map();
  for (const o of overrides) {
    const w = String(o.word ?? '').toLowerCase();
    if (!w || !Number.isInteger(o.stage) || o.stage < 0 || o.stage >= stages.length || !o.comment) {
      problems.push(`bad override ${JSON.stringify(o)}: needs word, stage 0-${stages.length - 1} and comment`);
    } else if (override.has(w) || heart.has(w)) {
      problems.push(`override "${w}" is also an override or heart word`);
    } else override.set(w, o.stage);
  }
  const nameSet = new Set();
  for (const n of names) {
    const w = String(n).toLowerCase();
    if (override.has(w) || heart.has(w)) problems.push(`name "${n}" is also an override or heart word`);
    nameSet.add(w);
  }
  if (problems.length) throw new Error('tagger data is inconsistent:\n  ' + problems.join('\n  '));

  const U = (t) => unitStage.get(t);
  const F = (f) => featureStage.get(f);

  // ---- syllable parser over one plain lower-case word (letters only) ----
  // true when some multi-letter unit occurs in w across the boundary between adjacent units a and b
  const splitsUnit = (w, a, b) => MULTI.some((t) => {
    for (let q = Math.max(a.s, b.s - t.length + 1); q < b.s; q++) if (q + t.length <= b.e && w.startsWith(t, q)) return true;
    return false;
  });

  function onsets(w, i) {
    const out = [{ units: [], end: i }];
    const walk = (units, j) => {
      if (units.length === 3) return;
      for (const t of ONSET) {
        if (!w.startsWith(t, j)) continue;
        const prev = units[units.length - 1];
        if (prev && prev.t === t && t.length === 1) continue; // doubled letter is not a blend
        const unit = { t, s: j, e: j + t.length };
        if (prev && splitsUnit(w, prev, unit)) continue;
        const next = [...units, unit];
        out.push({ units: next, end: j + t.length });
        walk(next, j + t.length);
      }
    };
    walk([], i);
    return out;
  }

  function codas(w, k, nucleus) {
    const out = [{ units: [], end: k }];
    const shortVowel = isVowel(nucleus);
    const walk = (units, j) => {
      if (j === w.length || units.length === 3) return;
      for (const t of FINAL_E) {
        if (!w.startsWith(t, j) || j + t.length !== w.length) continue;
        // right after a lone short vowel, ce/ge/se/ze is the VCe pattern (face = f-a_e-c), not short vowel + silent e
        if (t !== 've' && shortVowel && units.length === 0) continue;
        const unit = { t, s: j, e: j + 2 };
        const prev = units[units.length - 1];
        if (prev && splitsUnit(w, prev, unit)) continue;
        out.push({ units: [...units, unit], end: w.length });
      }
      for (const t of CODA) {
        if (!w.startsWith(t, j)) continue;
        if (SHORT_ONLY_CODA.has(t) && !(shortVowel && units.length === 0)) continue;
        const prev = units[units.length - 1];
        if (prev && prev.t === t && t.length === 1) continue;
        const unit = { t, s: j, e: j + t.length };
        if (prev && splitsUnit(w, prev, unit)) continue;
        const next = [...units, unit];
        out.push({ units: next, end: j + t.length });
        walk(next, j + t.length);
      }
    };
    walk([], k);
    return out;
  }

  // afterCons: the previous syllable ended in a consonant letter, so this one may start with its vowel (pock-et)
  function syllables(w, i, initial, afterCons = false) {
    const out = [];
    const n = w.length;
    if (!initial && NO_CROSS_SPLIT.some((t) => w.startsWith(t, i - 1))) return out;
    // a word ending in -tion/-sion/-ture keeps that ending as its own last syllable (never pict-ure or pi-cture)
    const unitEnd = FINAL_SYLLABLES.find((f) => w.endsWith(f) && w.length > f.length);
    const cut = unitEnd ? n - unitEnd.length : -1;
    const push = (onset, nucleus, coda, end, extra = {}) => {
      if (unitEnd && i < cut && end > cut) return;
      // V|Ce after an open syllable is the silent e of a VCe word part, never its own syllable (care-ful, not ca-re-ful)
      if (!initial && !afterCons && nucleus.t === 'e' && coda.length === 0 && onset.length === 1 && onset[0].t.length === 1) return;
      const units = [...onset, nucleus, ...coda];
      const feats = new Set();
      if (onset.length >= 2 || coda.length >= 2) feats.add('clusters');
      if (isVowel(nucleus.t) && coda.length === 0) feats.add('open-syllable');
      for (const u of units) if (u.t === 'c' && !u.vce && /[eiy]/.test(w[u.e] ?? '')) feats.add('soft-c');
      let stage = Math.max(...units.map((u) => U(u.t)), ...[...feats].map(F));
      const codaText = coda.map((u) => u.t).join('');
      out.push({
        end, units, feats, stage,
        // shapes a multi-syllable word may not end in: silent final e read as a vowel, and -ed / -ing read as a syllable
        badFinal: coda.length === 0 && nucleus.t === 'e' ||
          (nucleus.t === 'e' && codaText === 'd') || (nucleus.t === 'i' && codaText === 'ng'),
        ...extra,
      });
    };
    if (!initial && FINAL_SYLLABLES.includes(w.slice(i))) { // -tion, -sion, -ture are read as one unit
      push([], { t: '-' + w.slice(i), s: i, e: n }, [], n);
      return out;
    }
    if (unitEnd && i > cut) return out;
    for (const { units: onset, end: j } of onsets(w, i)) {
      if (j >= n) continue;
      // no vowel-vowel split: "rain" is never ra-in
      if (!initial && onset.length === 0 && !afterCons) continue;
      if (!initial && onset.length === 1 && onset[0].t.length === 1 && LE_ONSETS.has(onset[0].t) && w.slice(j) === 'le') {
        push(onset, { t: '-le', s: j, e: n }, [], n);
      }
      for (const r of RIMES) if (w.startsWith(r, j)) push(onset, { t: r, s: j, e: j + 3 }, [], j + 3);
      const v = w[j];
      if (isVowel(v)) {
        const inner = v === 'e' ? [...VCE_INNER, 'r'] : VCE_INNER;
        for (const c of inner) {
          const k = j + 1 + c.length;
          if (w.startsWith(c, j + 1) && w[k] === 'e' && !isVowel(w[k + 1])) {
            push(onset, { t: SPLIT[v], s: j, e: j + 1, silentE: k }, [{ t: c, s: j + 1, e: k, vce: true }], k + 1);
          }
        }
      }
      const nuclei = TEAMS.filter((t) => w.startsWith(t, j));
      if (isVowel(v)) nuclei.push(v);
      if (v === 'y' && onset.length > 0) nuclei.push('y-vowel');
      for (const t of nuclei) {
        const len = t === 'y-vowel' ? 1 : t.length;
        const nucleus = { t, s: j, e: j + len };
        if (CLOSED_E_UNITS.has(t)) { push(onset, nucleus, [], j + len); continue; }
        for (const { units: coda, end } of codas(w, j + len, t)) {
          const ct = coda.map((u) => u.t).join('');
          if ((t === 'i' && (ct === 'ld' || ct === 'nd')) || (t === 'o' && (ct === 'ld' || ct === 'lt'))) continue; // RIMES
          push(onset, nucleus, coda, end);
        }
      }
    }
    return out;
  }

  // lowest stage wins; ties go to the plainest parse (fewer syllables, units, features) so graphemes read naturally
  const rank = (p) => [p.stage, p.sylls, p.units.length, p.feats.size];
  const better = (a, b) => {
    if (!b) return true;
    const x = rank(a);
    const y = rank(b);
    for (let k = 0; k < x.length; k++) if (x[k] !== y[k]) return x[k] < y[k];
    return false;
  };

  function decodeLetters(w) {
    const n = w.length;
    const memo = new Map();
    // a vowel-initial syllable may follow only a coda that cannot start the next syllable (pock-et, kitch-en, fox-es)
    const endsCons = (s) => KEEP_CODA.has(s.units[s.units.length - 1].t);
    const rest = (i, afterCons) => { // parse w[i..] as one or more non-initial syllables
      const key = i + (afterCons ? 'c' : 'v');
      if (memo.has(key)) return memo.get(key);
      let best = null;
      for (const s of syllables(w, i, false, afterCons)) {
        let cand;
        if (s.end === n) {
          if (s.badFinal) continue;
          cand = { stage: s.stage, units: s.units, feats: s.feats, sylls: 1 };
        } else {
          const r = rest(s.end, endsCons(s));
          if (!r) continue;
          cand = { stage: Math.max(s.stage, r.stage), units: [...s.units, ...r.units], feats: new Set([...s.feats, ...r.feats]), sylls: 1 + r.sylls };
        }
        if (better(cand, best)) best = cand;
      }
      memo.set(key, best);
      return best;
    };
    let best = null;
    for (const s of syllables(w, 0, true)) {
      let cand;
      if (s.end === n) cand = { stage: s.stage, units: s.units, feats: s.feats, sylls: 1 };
      else {
        const r = rest(s.end, endsCons(s));
        if (!r) continue;
        const feats = new Set([...s.feats, ...r.feats, 'multisyllable']);
        cand = { stage: Math.max(s.stage, r.stage, F('multisyllable')), units: [...s.units, ...r.units], feats, sylls: 1 + r.sylls };
      }
      if (better(cand, best)) best = cand;
    }
    return best && { stage: best.stage, via: 'decode', graphemes: best.units.map((u) => u.t), features: [...best.feats], sylls: best.sylls };
  }

  // ---- morphology: suffixes (with doubling / drop-e / y-to-i), prefixes, contractions ----

  // one-syllable stem ending in a single vowel letter + single consonant: English doubles before a vowel suffix
  const needsDoubling = (stem) => /^[^aeiou]*[aeiou][bcdfgklmnprstvz]$/.test(stem.replace(/qu/g, 'q'));

  function combine(parts, extraStages, extraFeats, sep = '') {
    const stage = Math.max(...parts.map((p) => p.stage), ...extraStages);
    const via = parts.find((p) => p.via === 'override')?.via ?? parts.find((p) => p.via === 'heart')?.via ??
      parts.find((p) => p.via === 'name')?.via ?? 'decode';
    const graphemes = parts.flatMap((p, i) => (i && sep ? [sep, ...p.graphemes] : p.graphemes));
    const features = [...new Set([...parts.flatMap((p) => p.features ?? []), ...extraFeats])];
    return { stage, via, graphemes, features };
  }

  function suffixReadings(w, opts) {
    const out = [];
    for (const sfx of SUFFIXES) {
      const s = sfx.slice(1);
      if (!w.endsWith(s) || w.length <= s.length) continue;
      const base = w.slice(0, -s.length);
      const sfxPart = { stage: U(sfx), via: 'decode', graphemes: [sfx], features: [] };
      const tryStem = (stem, change) => {
        const p = place(stem, opts);
        if (!p) return;
        const extra = change ? [F(change)] : [];
        out.push(combine([p, sfxPart], extra, change ? [change] : []));
      };
      const vowelSuffix = isVowel(s[0]) || s[0] === 'y';
      if (vowelSuffix) {
        const endsConsE = base.endsWith('e') && isCons(base[base.length - 2]);
        // unchanged base: not if English would have doubled (hop -> hopped) or dropped an e (hope -> hoped)
        const last0 = base[base.length - 1];
        const endsOpenVowel = isVowel(last0) && !isVowel(base[base.length - 2]) && last0 !== 'o' && last0 !== 'e';
        if (!needsDoubling(base) && !endsConsE && !endsOpenVowel && !(base.endsWith('e') && s[0] === 'e')) {
          if (sfx !== '-es' || /(s|x|z|ch|sh|o)$/.test(base)) tryStem(base);
        }
        const last = base[base.length - 1];
        if (isCons(last) && base[base.length - 2] === last && !'wxy'.includes(last) && needsDoubling(base.slice(0, -1))) {
          tryStem(base.slice(0, -1), 'doubling');
        }
        if (isCons(last) && sfx !== '-es') tryStem(base + 'e', 'drop-e');
        if (base.endsWith('i') && s[0] !== 'i' && isCons(base[base.length - 2])) tryStem(base.slice(0, -1) + 'y', 'y-to-i');
      } else {
        const okPlain = sfx === '-s'
          ? !/(s|x|z|ch|sh)$/.test(base) && !(base.endsWith('y') && isCons(base[base.length - 2]))
          : !(base.endsWith('y') && isCons(base[base.length - 2]));
        if (okPlain) tryStem(base);
        if (base.endsWith('i') && isCons(base[base.length - 2])) tryStem(base.slice(0, -1) + 'y', 'y-to-i');
      }
    }
    return out;
  }

  function prefixReadings(w, opts) {
    const out = [];
    for (const pre of PREFIXES) {
      const p = pre.slice(0, -1);
      if (!w.startsWith(p) || w.length - p.length < 2) continue;
      const rest = place(w.slice(p.length), opts);
      if (rest) out.push(combine([{ stage: U(pre), via: 'decode', graphemes: [pre], features: [] }, rest], [], []));
    }
    return out;
  }

  function cliticReadings(w, opts) {
    const out = [];
    for (const c of CLITICS) {
      if (!w.endsWith(c) || w.length <= c.length) continue;
      const stems = [w.slice(0, -c.length)];
      if (c === "n't" && w.slice(0, -2).endsWith('n')) stems.push(w.slice(0, -2)); // can't = can + 't
      for (const stem of stems) {
        const p = place(stem, opts);
        if (p) out.push(combine([p, { stage: U(c), via: 'decode', graphemes: [c], features: [] }], [], []));
      }
    }
    return out;
  }

  const memo = new Map();
  /** Best reading of a normalised word, or null. opts.nonsense: decode only (no heart, override or name). */
  function place(w, opts = {}) {
    const key = (opts.nonsense ? '!' : '') + w;
    if (memo.has(key)) return memo.get(key);
    memo.set(key, null); // guards recursion
    let best = null;
    const consider = (r) => { if (r && (!best || r.stage < best.stage)) best = r; };
    if (!opts.nonsense && override.has(w)) best = { stage: override.get(w), via: 'override', graphemes: [w], features: [] };
    else if (!opts.nonsense && heart.has(w)) {
      // a heart word reads at its heart stage; its spelling-only decode would give the wrong sound
      const d = /^[a-z]+$/.test(w) ? decodeLetters(w) : null;
      best = { stage: heart.get(w), via: 'heart', graphemes: d ? d.graphemes : [...w], features: [] };
    } else if (!opts.nonsense && nameSet.has(w)) best = { stage: 0, via: 'name', graphemes: [w], features: [] };
    else if (w.includes('-')) {
      const parts = w.split('-').filter(Boolean).map((p) => place(p, opts));
      if (parts.length && parts.every(Boolean)) best = combine(parts, [], [], '-');
    } else if (w.includes("'")) {
      cliticReadings(w, opts).forEach(consider);
    } else if (/^[a-z]+$/.test(w)) {
      consider(decodeLetters(w));
      suffixReadings(w, opts).forEach(consider);
      prefixReadings(w, opts).forEach(consider);
    }
    memo.set(key, best);
    return best;
  }

  function normalise(word) {
    return String(word).toLowerCase().replace(/[‘’ʼ]/g, "'")
      .replace(/^[^a-z0-9]+/, '').replace(/[^a-z0-9]+$/, '');
  }

  /**
   * stageOf(word, { nonsense }) -> { stage, via: 'decode'|'heart'|'override'|'name', graphemes, features }.
   * Throws UndecodableWordError when no reading exists. nonsense: true skips heart words, overrides and names.
   */
  function stageOf(word, opts = {}) {
    const w = normalise(word);
    if (!w) throw new UndecodableWordError(`"${word}" has no letters to read`, [{ word, reason: 'no letters' }]);
    if (/[0-9]/.test(w)) {
      throw new UndecodableWordError(`"${word}" contains digits; write the number as words`, [{ word, reason: 'digits' }]);
    }
    const r = place(w, opts);
    if (!r) {
      throw new UndecodableWordError(
        `"${word}" cannot be read at any stage (no grapheme segmentation fits). Add it to content/word-overrides.json ` +
          'with a comment, or to content/names.json if it is a name.',
        [{ word, reason: 'undecodable' }],
      );
    }
    return { stage: r.stage, via: r.via, graphemes: r.graphemes, features: r.features };
  }

  const SENTENCE_END = /[.!?]["'”’)]*$/;
  const OPENING_QUOTE = /^["'“‘(]/;
  const I_FORMS = new Set(['i', "i'm", "i'll", "i've", "i'd"]);

  /**
   * stageOfText(text, { nonsense }) -> { stage, words: [{ word, stage, via, graphemes }] }, stage = max over words.
   * A capitalised word that does not start a sentence is taken as a name and must be declared in content/names.json.
   * Every unreadable word is collected and reported in one UndecodableWordError.
   */
  function stageOfText(text, opts = {}) {
    const raw = String(text).split(/[\s—–]+/).filter(Boolean);
    const words = [];
    const bad = [];
    let sentenceStart = true;
    for (const tok of raw) {
      const word = tok.replace(/^[^A-Za-z0-9]+/, '').replace(/[^A-Za-z0-9]+$/, '');
      const startsSentence = sentenceStart || OPENING_QUOTE.test(tok);
      sentenceStart = SENTENCE_END.test(tok);
      if (!word) continue;
      const lower = normalise(word);
      const titleCase = /^[A-Z]/.test(word) && word !== word.toUpperCase() || (word.length === 1 && /[A-Z]/.test(word));
      if (titleCase && !startsSentence && !I_FORMS.has(lower) && !nameSet.has(lower)) {
        bad.push({ word, reason: 'looks like a name: declare it in content/names.json' });
        continue;
      }
      try {
        const r = stageOf(word, opts);
        words.push({ word, stage: r.stage, via: r.via, graphemes: r.graphemes });
      } catch (e) {
        if (!(e instanceof UndecodableWordError)) throw e;
        bad.push(...e.words);
      }
    }
    if (bad.length) {
      throw new UndecodableWordError(
        `cannot tag ${JSON.stringify(String(text))}: ` + bad.map((b) => `"${b.word}" (${b.reason})`).join(', '), bad);
    }
    if (!words.length) throw new UndecodableWordError(`${JSON.stringify(String(text))} has no words`, []);
    return { stage: Math.max(...words.map((x) => x.stage)), words };
  }

  /** The hardest unit of a stageOf result: the grapheme (or feature) with the highest stage, for the hint glow. */
  function trickyOf(result) {
    let best = null;
    for (const g of result.graphemes) {
      const s = unitStage.get(g);
      if (s !== undefined && (!best || s > best.stage)) best = { unit: g, stage: s };
    }
    return best ? best.unit : null;
  }

  return { stageOf, stageOfText, trickyOf, unitStage: (t) => unitStage.get(t), stages };
}

let defaultTagger;
const tagger = () => (defaultTagger ??= createTagger(loadContentData()));
export const stageOf = (word, opts) => tagger().stageOf(word, opts);
export const stageOfText = (text, opts) => tagger().stageOfText(text, opts);
export const trickyOf = (result) => tagger().trickyOf(result);
