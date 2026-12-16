import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createTagger } from '../../scripts/tagger.mjs';
import { EFFECTS } from '../../scripts/content-lib.mjs';
import { okEmoji, buildable, tilesUpTo, loadBlocklist, MIN, MAX_RHYMES_PER_STAGE, plural, verbForms, baseCandidates, FALSE_PAIRS } from '../../scripts/play-lib.mjs';

const APP = path.resolve(import.meta.dirname, '../..');
const rd = (f) => JSON.parse(fs.readFileSync(path.join(APP, f), 'utf8'));
const PLAY = rd('src/gen/play.json');
const stagesFile = rd('content/stages.json').stages;
const tagger = createTagger({ stages: stagesFile, overrides: rd('content/word-overrides.json').overrides, names: rd('content/names.json').names });
const blocklist = loadBlocklist(path.join(APP, 'content/play'));
const HEART = new Set(stagesFile.flatMap((s) => s.heart));
const clone = (o) => JSON.parse(JSON.stringify(o));
const ID = /^[a-z0-9]{2,4}$/;
const STAGES = 12;
const range = [...Array(STAGES).keys()];
const countBy = (list, key) => { const c = Array(STAGES).fill(0); for (const x of list) c[key(x)]++; return c; };
const bytes = (v) => JSON.stringify(v).length;

// words that must never appear in any list, whatever the sources say (the blocklist file holds the merge exceptions)
const NEVER = ['kill', 'killed', 'die', 'died', 'dead', 'death', 'fat', 'ugly', 'dumb', 'stupid', 'hate', 'gun', 'sex', 'beer', 'wine',
  'drunk', 'drug', 'drugs', 'blood', 'hell', 'damn', 'butt', 'poop', 'pee', 'sin', 'devil', 'slave', 'stab', 'shoot', 'murder', 'war',
  'suck', 'sucks', 'sucked', 'sucking', 'hump', 'humps', 'nips', 'bikini'];
// graphemes of a word; an override word is one big grapheme, so decode it as if it were a made-up word when that works
const unitsOf = (w) => { try { return tagger.stageOf(w, { nonsense: true }).graphemes; } catch { return tagger.stageOf(w).graphemes; } };

// ---- every machine-checkable rule is a function from the data to a list of problems ----
const rules = {
  words(p) {
    const out = [];
    const ws = Object.entries(p.words);
    if (ws.length < 3500 || ws.length > 6000) out.push(`${ws.length} words, needs 3500-6000`);
    for (const [w, e] of ws) {
      if (!/^[a-z]{2,8}$/.test(w)) out.push(`${w}: must be 2-8 letters a-z`);
      if (!Number.isInteger(e.s) || e.s < 0 || e.s > 11) out.push(`${w}: stage ${e.s} is not 0-11`);
      if (typeof e.t !== 'string' || e.t.split('-').join('') !== w) out.push(`${w}: tiles "${e.t}" do not spell it`);
      else if (e.t.split('-').some((t) => !/^[a-z]+$/.test(t))) out.push(`${w}: tiles "${e.t}" hold something that is not a letter tile`);
    }
    return out;
  },
  /** tiles are letters taught by the word's stage; heart words (the, said, was) and override words are the exception */
  tilesKnown(p) {
    const out = [];
    for (const [w, e] of Object.entries(p.words)) {
      const via = tagger.stageOf(w).via;
      if (via === 'heart' || via === 'override') continue;
      const known = tilesUpTo(stagesFile, e.s);
      for (const t of e.t.split('-')) if (!known.has(t)) out.push(`${w} (stage ${e.s}): tile "${t}" is not taught by then`);
    }
    return out;
  },
  /** the stage is the tagger's, except a plural/-ed/-ing/comparative form takes at least its base word's stage */
  stages(p) {
    const out = [];
    for (const [w, e] of Object.entries(p.words)) {
      const r = tagger.stageOf(w);
      if (!r) { out.push(`${w}: the tagger cannot read it`); continue; }
      if (e.s < r.stage) out.push(`${w}: stage ${e.s} is below the tagger's ${r.stage}`);
      else if (e.s > r.stage && ![...baseCandidates(w)].some((b) => p.words[b])) out.push(`${w}: stage ${e.s} is above the tagger's ${r.stage} and it is not an inflected form`);
    }
    return out;
  },
  /** a plural, -ed, -ing, comparative or -y/-ly/-ful form is never below the word it is made from */
  derived(p) {
    const out = [];
    for (const [w, e] of Object.entries(p.words)) {
      if (FALSE_PAIRS.has(w)) continue;
      for (const b of baseCandidates(w)) if (p.words[b] && e.s < p.words[b].s) out.push(`${w} (stage ${e.s}) is below ${b} (stage ${p.words[b].s})`);
    }
    return out;
  },
  /** extra: sorted real words that are accepted but never played; in no other list */
  extra(p) {
    const out = [];
    if (!Array.isArray(p.extra) || p.extra.length < 100) out.push('extra is missing or tiny');
    const x = p.extra ?? [];
    if (x.join() !== [...x].sort().join()) out.push('extra is not sorted');
    if (new Set(x).size !== x.length) out.push('extra repeats a word');
    for (const w of x) {
      if (!/^[a-z]{2,8}$/.test(w)) out.push(`extra ${w}: must be 2-8 letters a-z`);
      if (p.words[w]) out.push(`extra ${w}: is also in words`);
      if (blocklist.has(w) || NEVER.includes(w)) out.push(`extra ${w}: unsafe`);
    }
    return out;
  },
  noBlocked(p) {
    const all = new Set(Object.keys(p.words));
    const out = [];
    for (const w of all) if (blocklist.has(w)) out.push(`${w}: is on the blocklist`);
    for (const w of NEVER) if (all.has(w)) out.push(`${w}: must never be a word`);
    return out;
  },
  pictures(p) {
    const out = [];
    const seen = new Set();
    for (const e of p.pictures) {
      const at = `pictures ${e.w}`;
      if (!p.words[e.w]) { out.push(`${at}: not in words`); continue; }
      if (seen.has(e.w)) out.push(`${at}: listed twice`);
      seen.add(e.w);
      if (!okEmoji(e.pic)) out.push(`${at}: pic ${e.pic} is not an emoji from Emoji 13 or older`);
      if (!Array.isArray(e.clues) || e.clues.length !== 4) { out.push(`${at}: needs exactly 4 clues`); continue; }
      if (new Set(e.clues).size !== 4) out.push(`${at}: a clue repeats`);
      if (e.clues.includes(e.pic)) out.push(`${at}: a clue is the word's own picture`);
      for (const c of e.clues) if (!okEmoji(c)) out.push(`${at}: clue ${c} is not an emoji from Emoji 13 or older`);
    }
    countBy(p.pictures.filter((e) => p.words[e.w]), (e) => p.words[e.w].s).forEach((n, s) => {
      if (n < MIN.pictures[s]) out.push(`pictures: stage ${s} has ${n}, needs ${MIN.pictures[s]}`);
    });
    return out;
  },
  rhymes(p) {
    const out = [];
    const ids = new Set();
    const owner = new Map();
    for (const f of p.rhymes) {
      const at = `rhymes ${f.id}`;
      if (!ID.test(f.id)) out.push(`${at}: bad id`);
      if (ids.has(f.id)) out.push(`${at}: id used twice`);
      ids.add(f.id);
      if (!/^[a-z]+$/.test(f.sound)) out.push(`${at}: bad sound "${f.sound}"`);
      if (!Array.isArray(f.words) || f.words.length < 4) { out.push(`${at}: needs 4+ words`); continue; }
      let top = 0;
      for (const w of f.words) {
        if (!p.words[w]) { out.push(`${at}: "${w}" is not in words`); continue; }
        top = Math.max(top, p.words[w].s);
        if (owner.has(w)) out.push(`${at}: "${w}" is also in ${owner.get(w)}`);
        owner.set(w, f.id);
      }
      if (new Set(f.words).size !== f.words.length) out.push(`${at}: a word repeats`);
      if (f.s < top) out.push(`${at}: s ${f.s} is below its hardest word (${top})`);
      if (f.s > top) out.push(`${at}: s ${f.s} is above its hardest word (${top})`);
    }
    countBy(p.rhymes, (f) => f.s).forEach((n, s) => {
      if (n < MIN.rhymes[s]) out.push(`rhymes: stage ${s} has ${n}, needs ${MIN.rhymes[s]}`);
      if (n > MAX_RHYMES_PER_STAGE) out.push(`rhymes: stage ${s} has ${n}, at most ${MAX_RHYMES_PER_STAGE}`);
    });
    return out;
  },
  gardens(p) {
    const out = [];
    const ids = new Set();
    const sets = new Set();
    const words = Object.keys(p.words);
    for (const g of p.gardens) {
      const at = `gardens ${g.id}`;
      if (!ID.test(g.id)) out.push(`${at}: bad id`);
      if (ids.has(g.id)) out.push(`${at}: id used twice`);
      ids.add(g.id);
      if (!Array.isArray(g.tiles) || g.tiles.length !== 7) { out.push(`${at}: needs 7 tiles`); continue; }
      const key = `${g.s}:${[...g.tiles].sort()}`;
      if (sets.has(key)) out.push(`${at}: same tiles as another garden of stage ${g.s}`);
      sets.add(key);
      const known = tilesUpTo(stagesFile, g.s);
      for (const t of g.tiles) if (!known.has(t)) out.push(`${at}: tile "${t}" is not taught by stage ${g.s}`);
      const mine = words.filter((w) => p.words[w].s <= g.s && buildable(w, g.tiles));
      if (mine.length < 8) out.push(`${at}: only ${mine.length} words can be built`);
      if (g.s >= 3) {
        const taught = mine.filter((w) => unitsOf(w).some((u) => tagger.unitStage(u) === g.s));
        const need = g.s === 10 ? 1 : 3; // stage 10 teaches suffixes, and few words fit seven tiles
        if (taught.length < need) out.push(`${at}: only ${taught.length} word(s) use what stage ${g.s} teaches, needs ${need}`);
      }
    }
    const c = countBy(p.gardens, (g) => g.s);
    c.forEach((n, s) => {
      if (n > 10) out.push(`gardens: stage ${s} has ${n}, at most 10`);
      if (n < 1) out.push(`gardens: stage ${s} has none`);
    });
    return out;
  },
  parts(p) {
    const out = [];
    const ids = new Set();
    for (const kind of ['who', 'did', 'where']) {
      const pics = new Set();
      for (const x of p.parts[kind]) {
        const at = `parts ${kind} "${x.text}"`;
        if (!ID.test(x.id)) out.push(`${at}: bad id`);
        if (ids.has(x.id)) out.push(`${at}: id ${x.id} used twice`);
        ids.add(x.id);
        if (!okEmoji(x.pic)) out.push(`${at}: pic ${x.pic} is not an emoji from Emoji 13 or older`);
        if (pics.has(x.pic)) out.push(`${at}: pic ${x.pic} repeats in the ${kind} list`);
        pics.add(x.pic);
        if (kind === 'did' && !EFFECTS.includes(x.effect)) out.push(`${at}: effect "${x.effect}" is not one of ${EFFECTS.join(' ')}`);
        if (kind !== 'did' && 'effect' in x) out.push(`${at}: only did parts carry an effect`);
        if (/[.!?]$/.test(x.text)) out.push(`${at}: no end punctuation, the game adds it`);
        let top = 0;
        for (const w of x.text.toLowerCase().split(' ')) {
          if (w === 'a') continue; // the only one-letter word (the word list holds 2-8 letters)
          if (!p.words[w]) { out.push(`${at}: "${w}" is not in words`); continue; }
          top = Math.max(top, p.words[w].s);
        }
        if (x.s !== top) out.push(`${at}: s ${x.s} but its hardest word is ${top}`);
      }
      countBy(p.parts[kind], (x) => x.s).forEach((n, s) => {
        if (n < MIN[kind][s]) out.push(`parts ${kind}: stage ${s} has ${n}, needs ${MIN[kind][s]}`);
      });
    }
    return out;
  },
  /** the ids a stage-11 girl can read, as the game stores them, must stay small */
  sizes(p) {
    const out = [];
    const lists = {
      rhymes: p.rhymes.map((f) => f.id),
      gardens: p.gardens.map((g) => g.id),
      parts: [...p.parts.who, ...p.parts.did, ...p.parts.where].map((x) => x.id),
    };
    for (const [k, v] of Object.entries(lists)) if (bytes(v) >= 900) out.push(`${k}: ids take ${bytes(v)} bytes, limit 900`);
    return out;
  },
};

describe('play.json on the real data', () => {
  it('has the agreed shape', () => {
    expect(PLAY.v).toBe(1);
    expect(Object.keys(PLAY).sort()).toEqual(['extra', 'gardens', 'parts', 'pictures', 'rhymes', 'v', 'words']);
    expect(Object.keys(PLAY.parts).sort()).toEqual(['did', 'where', 'who']);
  });
  for (const name of Object.keys(rules)) it(`rule: ${name}`, () => expect(rules[name](PLAY)).toEqual([]));

  it('covers stages 0-4 nearly completely and has no empty stage', () => {
    const c = countBy(Object.values(PLAY.words), (e) => e.s);
    c.forEach((n, s) => expect(n, `stage ${s}`).toBeGreaterThan(20));
    expect(c.slice(0, 5).reduce((a, b) => a + b, 0)).toBeGreaterThan(1400);
  });
  it('holds the stage-0 words a first reader meets', () => {
    for (const w of ['am', 'at', 'sat', 'tap', 'pin', 'man', 'map', 'the']) expect(PLAY.words[w], w).toBeDefined();
    expect(PLAY.words.sat).toMatchObject({ s: 0, t: 's-a-t' });
    expect(PLAY.words.cake).toMatchObject({ t: 'c-a-k-e' }); // split vowel is two tiles
    expect(PLAY.words.ship.t).toBe('sh-i-p');
  });
  it('is the same every time (fixed seed, stable ids)', () => {
    const again = rd('src/gen/play.json');
    expect(again.gardens.map((g) => g.id)).toEqual(PLAY.gardens.map((g) => g.id));
  });
});

// each rule is seen to fail on deliberately broken input, so a green run above means something
describe('every rule fails on broken data', () => {
  const bad = (name, mutate, match) => it(`${name}: ${match}`, () => {
    const p = clone(PLAY);
    mutate(p);
    const probs = rules[name](p);
    expect(probs.length, `${name} found nothing`).toBeGreaterThan(0);
    expect(probs.join('\n')).toMatch(match);
  });
  const first = (o) => Object.keys(o)[0];

  bad('words', (p) => { p.words.sat.t = 's-a-m'; }, /do not spell/);
  bad('words', (p) => { p.words['Cat'] = { s: 0, t: 'C-a-t' }; }, /2-8 letters/);
  bad('words', (p) => { p.words.sat.s = 12; }, /not 0-11/);
  bad('words', (p) => { for (const w of Object.keys(p.words).slice(0, 2500)) delete p.words[w]; }, /needs 3500-6000/);
  bad('tilesKnown', (p) => { p.words.sat.t = 'sa-t'; p.words.sat.s = 0; }, /not taught/);
  bad('tilesKnown', (p) => { p.words.ship.s = 1; }, /"sh"/);
  bad('stages', (p) => { p.words.ship.s = 0; }, /below the tagger/);
  bad('stages', (p) => { p.words.ship.s = 9; }, /not an inflected form/);
  bad('derived', (p) => { p.words.flying.s = 3; }, /below fly/);
  bad('derived', (p) => { p.words.colorful.s = 2; }, /below color/);
  bad('extra', (p) => { p.extra.push('zzz'); p.extra.sort(); p.extra.push('aaa'); }, /not sorted/);
  bad('extra', (p) => { p.extra.push(p.extra[0]); p.extra.sort(); }, /repeats/);
  bad('extra', (p) => { p.extra = p.extra.concat(['cat']).sort(); }, /also in words/);
  bad('extra', (p) => { p.extra = p.extra.concat(['suck']).sort(); }, /unsafe/);
  bad('extra', (p) => { p.extra = p.extra.concat(['Zebra9']).sort(); }, /2-8 letters/);
  bad('noBlocked', (p) => { p.words.suck = { s: 3, t: 's-u-ck' }; }, /never be a word/);
  bad('noBlocked', (p) => { p.words.dead = { s: 2, t: 'd-ea-d' }; }, /blocklist|never/);
  bad('noBlocked', (p) => { p.words.kill = { s: 3, t: 'k-i-ll' }; }, /never be a word/);
  bad('pictures', (p) => { p.pictures[0].clues[1] = p.pictures[0].clues[0]; }, /repeats/);
  bad('pictures', (p) => { p.pictures[0].clues[0] = p.pictures[0].pic; }, /own picture/);
  bad('pictures', (p) => { p.pictures[0].clues.pop(); }, /exactly 4/);
  bad('pictures', (p) => { p.pictures[0].pic = '🫠'; }, /Emoji 13/);
  bad('pictures', (p) => { p.pictures[0].w = 'zzzz'; }, /not in words/);
  bad('pictures', (p) => { p.pictures = p.pictures.filter((e) => p.words[e.w].s !== 3); }, /stage 3 has 0/);
  bad('rhymes', (p) => { p.rhymes[0].s = 5; }, /above its hardest/);
  bad('rhymes', (p) => { p.rhymes[0].words.pop(); p.rhymes[0].words.pop(); }, /4\+ words/);
  bad('rhymes', (p) => { p.rhymes[1].words[0] = p.rhymes[0].words[0]; }, /is also in/);
  bad('rhymes', (p) => { p.rhymes[1].id = p.rhymes[0].id; }, /used twice/);
  bad('rhymes', (p) => { p.rhymes[0].words[0] = 'zzzz'; }, /not in words/);
  bad('rhymes', (p) => { p.rhymes = p.rhymes.filter((f) => f.s !== 4); }, /stage 4 has 0/);
  bad('rhymes', (p) => { const f = p.rhymes.find((x) => x.s === 1); for (let i = 0; i < 4; i++) p.rhymes.push({ ...f, id: `x${i}`, words: [...f.words] }); }, /at most 8|is also in/);
  bad('gardens', (p) => { p.gardens[0].tiles.pop(); }, /7 tiles/);
  bad('gardens', (p) => { p.gardens[0].tiles = ['q', 'z', 'x', 'j', 'v', 'k', 'w']; }, /only \d+ words/);
  bad('gardens', (p) => { p.gardens[0].tiles[0] = 'ough'; }, /not taught/);
  bad('gardens', (p) => { p.gardens[5].id = p.gardens[4].id; }, /used twice/);
  bad('gardens', (p) => { p.gardens = p.gardens.filter((g) => g.s !== 6); }, /stage 6 has none/);
  bad('gardens', (p) => { const g = p.gardens.find((x) => x.s === 5); p.gardens.push({ ...g, id: 'zzz' }); }, /same tiles/);
  bad('gardens', (p) => { const g = p.gardens.find((x) => x.s === 7); g.tiles = ['t', 'a', 'p', 'i', 'n', 's', 'm']; }, /use what stage 7 teaches/);
  bad('parts', (p) => { p.parts.did[0].effect = 'explode'; }, /effect/);
  bad('parts', (p) => { p.parts.who[1].pic = p.parts.who[0].pic; }, /repeats in the who list/);
  bad('parts', (p) => { p.parts.who[0].s = 5; }, /hardest word/);
  bad('parts', (p) => { p.parts.where[0].id = p.parts.who[0].id; }, /used twice/);
  bad('parts', (p) => { p.parts.who[0].text = 'The zzzz'; }, /not in words/);
  bad('parts', (p) => { p.parts.where[0].text += '.'; }, /punctuation/);
  bad('parts', (p) => { p.parts.did = p.parts.did.filter((x) => x.s !== 4); }, /did: stage 4 has 0/);
  bad('sizes', (p) => { p.parts.who.push(...Array.from({ length: 40 }, (_, i) => ({ ...p.parts.who[0], id: `q${i}` }))); }, /parts: ids take/);
  bad('sizes', (p) => { p.rhymes.push(...Array.from({ length: 80 }, (_, i) => ({ ...p.rhymes[0], id: `r${i}` }))); }, /rhymes: ids take/);
  bad('sizes', (p) => { p.gardens.push(...Array.from({ length: 60 }, (_, i) => ({ ...p.gardens[0], id: `g${i}x` }))); }, /gardens: ids take/);
  void first;
});

describe('word-list helpers', () => {
  it('makes regular plurals and verb forms and nothing odd', () => {
    expect(plural('box')).toBe('boxes');
    expect(plural('city')).toBe('cities');
    expect(plural('dog')).toBe('dogs');
    expect(verbForms('hop')).toEqual(expect.arrayContaining(['hopped', 'hopping', 'hops']));
    expect(verbForms('bake')).toEqual(expect.arrayContaining(['baked', 'baking']));
    expect(verbForms('cry')).toEqual(expect.arrayContaining(['cried', 'crying']));
  });
});
