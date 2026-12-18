// The adventure's part of the content build: the spell book (content/adventure/words.json), the chapters (chapter1.json)
// and their levels (levels1.json) -> src/gen/adventure.json. Pure functions; scripts/content.mjs writes the file and
// fails the build on any problem returned here. What each rule is for: content/README.md "The adventure".
import fs from 'node:fs';
import path from 'node:path';
import { createTagger, UndecodableWordError } from './tagger.mjs';
import { okEmoji } from './play-lib.mjs';
import { BANDS } from '../src/adventure/bands.js';
import { COLORS, cluesProblems } from '../src/adventure/puzzles/clues-logic.js';
import { codeProblems } from '../src/adventure/puzzles/code-logic.js';
import { routeProblems } from '../src/adventure/puzzles/route-logic.js';
import { SIGNS, THINGS, thingOf } from '../src/adventure/puzzles/names.js';

export const NEEDS = ['cross', 'eat', 'light', 'climb', 'fly', 'open', 'warm', 'play', 'sleep'];
export const WHO = ['muddler', 'unicorn', 'wind', 'bear', 'plane'];
export const KINDS = ['clues', 'code', 'route'];
export const MIN_WORDS = 10; // for every need
export const MIN_EASY = 4; // of them at the first band, which all girls can read
export const MIN_VARIANTS = 4; // per puzzle and band: a second play and the two sisters get different ones
const HARDEST = 11;

const str = (v) => typeof v === 'string' && v.trim().length > 0;
const oneEmoji = (s) => okEmoji(s) && [...new Intl.Segmenter('en').segment(s)].length === 1;
const bare = (s) => String(s).toLowerCase().replace(/^(an?|the|some) /, '').replace(/[^a-z]/g, '');
/** Sentences in a spoken line; a cry of one word ("Whoa!", "Shhh!") is none. */
const sentences = (s) => s.split(/[.!?]+["')]*(?:\s+|$)/).filter((x) => x.trim().split(/\s+/).length > 1).length;

/** A tagger that also looks behind a plural: "gems" is spelled out at stage 2, but "gem" is pinned at 11 (soft g). */
function reader(data) {
  const tagger = createTagger(data);
  const pinned = new Map(data.overrides.map((o) => [o.word.toLowerCase(), o.stage]));
  const real = (w) => {
    const low = w.word.toLowerCase();
    const stem = w.via === 'decode' ? [low.replace(/s$/, ''), low.replace(/es$/, '')].find((x) => x !== low && pinned.has(x)) : null;
    return { ...w, stage: Math.max(w.stage, stem ? pinned.get(stem) : 0), tricky: tagger.trickyOf(w) };
  };
  return (text) => {
    const words = tagger.stageOfText(text).words.map(real);
    return { stage: Math.max(0, ...words.map((w) => w.stage)), words };
  };
}

/**
 * Do a clue's text and its rule speak of the same things? The words are written by hand, so this catches a slip: every
 * color, thing and arrow of the rule must stand in the text (and the other way round), and a "not" in both or in neither.
 */
export function sameThing({ text, rule }, colors = []) {
  const bad = [];
  const said = new Set(String(text).toLowerCase().match(/[a-z]+(?:'t)?/g) ?? []);
  const says = (id) => [id, THINGS[id]?.many].some((w) => said.has(w));
  const inRule = new Set((JSON.stringify(rule).match(/[a-z]+/gi) ?? []));
  for (const id of [...Object.keys(THINGS), ...colors, 'up', 'down']) if (says(id) !== inRule.has(id)) bad.push(`"${text}" and its rule do not agree on "${id}"`);
  const no = ['no', 'not', 'never', "don't", "can't"].some((w) => said.has(w));
  const ruleNo = ['not', 'one', 'never', 'avoid', 'away', 'until', 'noTwice', 'once'].some((k) => inRule.has(k)) || /"tall":false/.test(JSON.stringify(rule));
  if (no !== ruleNo) bad.push(`"${text}" and its rule do not agree on "not"`);
  return bad;
}

/** The spell book: { words: { <w>: { a, does, pic, art?, oops?, stage, graphemes? } }, errors, missing art }. */
export function buildWords(list, { read, hasArt = () => true }) {
  const errors = [];
  const missing = new Set();
  const words = {};
  if (!Array.isArray(list)) return { words, errors: ['words.json: expected { "words": [...] }'], missing: [] };
  for (const x of list) {
    const bad = [];
    if (!/^[a-z]{2,16}$/.test(x?.w ?? '')) bad.push('w must be 2-16 small letters, no space ("teddybear")');
    if (!str(x?.a) || !/^(an?|the|some) /.test(x.a)) bad.push('a must say it with its article ("a bridge", "some milk")');
    else if (bare(x.a) !== x.w) bad.push(`a ("${x.a}") says another word`);
    if (!Array.isArray(x?.does) || x.does.some((n) => !NEEDS.includes(n))) bad.push(`does must be a list of ${NEEDS.join(' | ')}`);
    else if (new Set(x.does).size !== x.does.length) bad.push('does names a need twice');
    if (!str(x?.pic)) bad.push('has no picture (pic)');
    else if (!oneEmoji(x.pic)) bad.push(`pic "${x.pic}" must be one emoji that the tablets know (Emoji 13 or older)`);
    if (x?.art !== undefined && !/^[a-z0-9-]+$/.test(x.art)) bad.push('art must be a file name without .webp');
    if (x?.oops !== undefined && !str(x.oops)) bad.push('oops, when given, must be a line');
    if (x?.w && Object.hasOwn(words, x.w)) bad.push('is in the book twice');
    if (bad.length) { errors.push(`words.json: "${x?.w ?? JSON.stringify(x)}" ${bad.join('; ')}`); continue; }
    // "teddy bear" is read as two words although she types it as one. A word the tagger cannot read counts as the hardest.
    let tagged = { stage: HARDEST, words: [] };
    try { tagged = read(x.a.replace(/^(an?|the|some) /, '').toLowerCase()); } catch (e) { if (!(e instanceof UndecodableWordError)) throw e; }
    const { w, art, ...rest } = x;
    words[w] = { ...rest, stage: tagged.stage };
    if (tagged.words.length === 1) words[w].graphemes = tagged.words[0].graphemes;
    if (art && hasArt(art)) words[w].art = art;
    else if (art) missing.add(art);
  }
  for (const need of NEEDS) {
    const own = Object.keys(words).filter((w) => words[w].does.includes(need));
    const easy = own.filter((w) => words[w].stage <= BANDS[0]);
    if (own.length < MIN_WORDS) errors.push(`words.json: only ${own.length} words ${need}; at least ${MIN_WORDS}`);
    if (easy.length < MIN_EASY) errors.push(`words.json: only ${easy.length} of the words that ${need} read at stage ${BANDS[0]} (${easy.join(', ')}); at least ${MIN_EASY}`);
  }
  return { words, errors, missing: [...missing] };
}

/** Checks one chapter and gives it as the app uses it (tagged words, levels merged in). */
export function buildChapter(chapter, { words, read, levels = null, isWord = () => false, file = 'chapter' }) {
  const errors = [];
  const seen = new Set();
  const out = { ...chapter, scenes: [] };
  if (!str(chapter?.id) || !str(chapter?.title) || !Array.isArray(chapter?.scenes)) return { chapter: null, errors: [`${file}: needs id, title and scenes`] };

  const spokenIn = (where, text, max = 2) => {
    if (!str(text)) errors.push(`${where} must be a line`);
    else if (sentences(text) > max) errors.push(`${where} has ${sentences(text)} sentences; at most ${max} are said at once`);
  };
  /** What she reads: at or below the band. Returns the tagged words for ReadingText. */
  const reading = (where, text, band) => {
    if (!str(text)) { errors.push(`${where} must be a text`); return []; }
    try {
      const r = read(text);
      const above = r.words.filter((w) => w.stage > band);
      if (above.length) errors.push(`${where} reads at stage ${r.stage}, above ${band}: ${above.map((w) => `"${w.word}" (${w.stage})`).join(', ')} in "${text}"`);
      return r.words;
    } catch (e) {
      if (!(e instanceof UndecodableWordError)) throw e;
      errors.push(`${where}: ${e.message}`);
      return [];
    }
  };
  const perBand = (where, v) => {
    const keys = Object.keys(v ?? {}).map(Number);
    const ok = BANDS.every((b) => keys.includes(b)) && keys.length === BANDS.length;
    if (!ok) errors.push(`${where} needs exactly the bands ${BANDS.join(', ')}`);
    return ok;
  };

  function spell(s, where) {
    if (!NEEDS.includes(s.needs)) { errors.push(`${where}: needs must be ${NEEDS.join(' | ')}`); return s; }
    spokenIn(`${where}.say`, s.say);
    spokenIn(`${where}.done`, s.done);
    if (!str(s.not) || /^[A-Z]/.test(s.not)) errors.push(`${where}.not goes on after "But ..." ("the bear is still hungry."): it starts small`);
    const works = new Set(Object.keys(words).filter((w) => words[w].does.includes(s.needs)));
    // nothing may tell an answer before she had an idea of her own
    const told = (field, text) => {
      for (const w of String(text).toLowerCase().match(/[a-z]+/g) ?? []) {
        if ([w, w.replace(/s$/, ''), w.replace(/es$/, '')].some((x) => works.has(x))) errors.push(`${where}.${field} names an answer: "${w}"`);
      }
    };
    told('say', s.say);
    told('not', s.not);
    const clueWords = {};
    if (perBand(`${where}.clue`, s.clue)) for (const b of BANDS) { clueWords[b] = reading(`${where}.clue[${b}]`, s.clue[b], b); told(`clue[${b}]`, s.clue[b]); }
    if (perBand(`${where}.ideas`, s.ideas)) {
      for (const b of BANDS) {
        const ideas = s.ideas[b];
        if (!Array.isArray(ideas) || ideas.length !== 3 || new Set(ideas).size !== 3) { errors.push(`${where}.ideas[${b}] must be 3 different words`); continue; }
        for (const w of ideas) {
          if (!Object.hasOwn(words, w)) errors.push(`${where}.ideas[${b}]: "${w}" is not in the spell book`);
          else if (!works.has(w)) errors.push(`${where}.ideas[${b}]: "${w}" does not ${s.needs}`);
          else if (words[w].stage > b) errors.push(`${where}.ideas[${b}]: "${w}" reads at stage ${words[w].stage}, above ${b}`);
        }
        const pics = ideas.map((w) => words[w]?.pic);
        if (new Set(pics).size !== 3) errors.push(`${where}.ideas[${b}]: two of the hint pictures look the same (${pics.join(' ')})`);
      }
    }
    return { ...s, clueWords };
  }

  const tagRules = (where, list, band) => list.map((c, i) => ({ ...c, words: reading(`${where}[${i}]`, c.text, band) }));
  const VARIANT = {
    clues(v, where, band) {
      if (!Array.isArray(v.trees) || !Array.isArray(v.clues)) return void errors.push(`${where}: needs trees and clues`);
      for (const [i, t] of v.trees.entries()) {
        if (!COLORS.includes(t.color)) errors.push(`${where}: tree ${i} has no known color`);
        for (const x of [...(t.on ?? []), ...Object.keys(t.n ?? {})]) if (!THINGS[x]) errors.push(`${where}: no picture for "${x}"`);
      }
      errors.push(...v.clues.flatMap((c) => sameThing(c, COLORS)).map((p) => `${where}: ${p}`), ...cluesProblems(v).map((p) => `${where}: ${p}`));
      return { ...v, clues: tagRules(`${where}.clues`, v.clues, band) };
    },
    code(v, where, band) {
      for (const s of [...v.key.map(([x]) => x), ...(v.solved ?? []).flatMap((x) => x.signs)]) if (!SIGNS.includes(s)) errors.push(`${where}: no crystal sign "${s}"`);
      if (!oneEmoji(v.pic)) errors.push(`${where}: pic must be an emoji`);
      reading(`${where}.answer`, v.answer, band);
      for (const s of v.solved ?? []) reading(`${where}.solved`, s.word, band);
      errors.push(...codeProblems(v, isWord).map((p) => `${where}: ${p}`));
      return { ...v, words: reading(`${where}.text`, v.text, band) };
    },
    route(v, where, band) {
      for (const t of v.map.things) if (!thingOf(t.id)) errors.push(`${where}: no picture for "${t.id}"`);
      errors.push(...v.rules.flatMap((c) => sameThing(c, [])).map((p) => `${where}: ${p}`), ...routeProblems(v).map((p) => `${where}: ${p}`));
      return { ...v, rules: tagRules(`${where}.rules`, v.rules, band) };
    },
  };
  function puzzle(s, where) {
    spokenIn(`${where}.say`, s.say);
    spokenIn(`${where}.done`, s.done);
    if (!KINDS.includes(s.kind)) { errors.push(`${where}: kind must be ${KINDS.join(' | ')}`); return s; }
    if (!perBand(`${where}.bands`, s.bands)) return s;
    if (s.kind === 'clues') {
      if (!Array.isArray(s.silly) || s.silly.length < 7 || !s.silly.every((x) => oneEmoji(x.pic) && str(x.say))) errors.push(`${where}.silly needs a picture and a line for what sits in each wrong tree (7 or more)`);
    }
    const bands = {};
    for (const b of BANDS) {
      const list = s.bands[b].variants;
      if (!Array.isArray(list) || list.length < MIN_VARIANTS) { errors.push(`${where}.bands[${b}] needs at least ${MIN_VARIANTS} variants`); continue; }
      // the puzzle gets only its band's data: what it says aloud goes along
      bands[b] = { say: s.say, ...(s.silly && { silly: s.silly }), variants: list.map((v, i) => VARIANT[s.kind](v, `${where}.bands[${b}].variants[${i}]`, b)) };
    }
    const { silly, ...rest } = s;
    return { ...rest, bands };
  }

  for (const scene of chapter.scenes) {
    const level = levels?.scenes?.[scene.id];
    if (levels && !level) errors.push(`${file}: levels have no scene "${scene.id}"`);
    const spots = (scene.spots ?? []).map((s) => {
      const where = `${file}: ${s.id}`;
      if (!/^[a-z]-[a-z]+$/.test(s.id ?? '')) errors.push(`${where}: a spot id looks like "w-river"`);
      if (seen.has(s.id)) errors.push(`${where}: the id is used twice`);
      seen.add(s.id);
      let done = s;
      if (s.type === 'talk') {
        if (!Array.isArray(s.lines) || !s.lines.length) errors.push(`${where}: a talk needs lines`);
        else s.lines.forEach((l, i) => { if (!WHO.includes(l.who)) errors.push(`${where}.lines[${i}]: who must be ${WHO.join(' | ')}`); spokenIn(`${where}.lines[${i}]`, l.say); });
      } else if (s.type === 'spell') done = spell(s, where);
      else if (s.type === 'puzzle') done = puzzle(s, where);
      else errors.push(`${where}: type must be talk, spell or puzzle`);
      if (!level) return done;
      const x = level.spots?.[s.id];
      if (!Number.isFinite(x)) errors.push(`${where}: the level of "${scene.id}" has no x for it`);
      return { ...done, x };
    });
    for (const id of Object.keys(level?.spots ?? {})) if (!spots.some((s) => s.id === id)) errors.push(`${file}: the level of "${scene.id}" has a spot "${id}" that the chapter does not know`);
    out.scenes.push({ ...scene, spots, ...(level && { level }) });
  }
  return { chapter: out, errors };
}

/** Reads content/adventure and builds src/gen/adventure.json's data: { adventure, errors, notes }. */
export function buildAdventure({ contentDir, artDir, isWord }) {
  const json = (f) => JSON.parse(fs.readFileSync(path.join(contentDir, f), 'utf8'));
  const read = reader({ stages: json('stages.json').stages, overrides: json('word-overrides.json').overrides, names: json('names.json').names });
  const notes = [];
  const book = buildWords(json('adventure/words.json').words, { read, hasArt: (name) => fs.existsSync(path.join(artDir, `${name}.webp`)) });
  if (book.missing.length) notes.push(`${book.missing.length} pictures not painted yet (the emoji shows)`);
  const hasLevels = fs.existsSync(path.join(contentDir, 'adventure/levels1.json'));
  if (!hasLevels) notes.push('content/adventure/levels1.json is missing: the chapter is written without its levels');
  const { chapter, errors } = buildChapter(json('adventure/chapter1.json'), { words: book.words, read, isWord, file: 'chapter1.json', levels: hasLevels ? json('adventure/levels1.json') : null });
  return { adventure: { words: book.words, chapters: [chapter] }, errors: [...book.errors, ...errors], notes, missingArt: book.missing };
}
export { reader };
