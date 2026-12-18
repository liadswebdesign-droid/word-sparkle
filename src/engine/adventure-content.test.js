// The adventure's build check (scripts/adventure-lib.mjs): the real chapter passes, and every rule is shown to fail on a
// bad example. Each bad example is the real content with one thing broken.
import { describe, expect, it } from 'vitest';
import stages from '../../content/stages.json';
import overrides from '../../content/word-overrides.json';
import names from '../../content/names.json';
import wordsFile from '../../content/adventure/words.json';
import chapterFile from '../../content/adventure/chapter1.json';
import play from '../gen/play.json';
import { buildChapter, buildWords, MIN_WORDS, NEEDS, reader, sameThing } from '../../scripts/adventure-lib.mjs';
import { BANDS } from '../adventure/bands.js';

const read = reader({ stages: stages.stages, overrides: overrides.overrides, names: names.names });
const real = new Set([...Object.keys(play.words), ...(play.extra ?? [])]);
const book = buildWords(wordsFile.words, { read });
const copy = (x) => structuredClone(x);

const wordErrors = (change) => { const list = copy(wordsFile.words); const out = change(list) ?? list; return buildWords(out, { read }).errors.join('\n'); };
function chapterErrors(change, opts = {}) {
  const c = copy(chapterFile);
  change(c, (id) => c.scenes.flatMap((s) => s.spots).find((s) => s.id === id));
  return buildChapter(c, { words: book.words, read, isWord: (w) => real.has(w), ...opts }).errors.join('\n');
}
const word = (list, w) => list.find((x) => x.w === w);

describe('the spell book', () => {
  it('is fine as it is, with enough words for every need', () => {
    expect(book.errors).toEqual([]);
    for (const need of NEEDS) {
      const own = Object.values(book.words).filter((w) => w.does.includes(need));
      expect(own.length, need).toBeGreaterThanOrEqual(MIN_WORDS);
      expect(own.filter((w) => w.stage <= 2).length, need).toBeGreaterThanOrEqual(4);
    }
  });
  it('gives the app a, does, pic, art, oops and stage', () => {
    expect(book.words.log).toMatchObject({ a: 'a log', stage: expect.any(Number), pic: expect.any(String) });
    expect(book.words.log.does).toContain('cross');
    expect(buildWords(wordsFile.words, { read, hasArt: () => false }).words.drum.art).toBeUndefined();
  });
  it('a word that nothing can be read off is the hardest, not an error', () => expect(book.words.tv.stage).toBe(11));
  it.each([
    ['a word that stands there twice', (l) => { l.push(copy(l[0])); }, /twice/],
    ['a word without a picture', (l) => { delete word(l, 'log').pic; }, /"log" has no picture/],
    ['a picture newer than the tablets', (l) => { word(l, 'log').pic = '\u{1FAE0}'; }, /one emoji/],
    ['two pictures', (l) => { word(l, 'log').pic = '🍎🍎'; }, /one emoji/],
    ['a need nobody knows', (l) => { word(l, 'log').does = ['dig']; }, /does must be a list/],
    ['a word she can not type', (l) => { word(l, 'teddybear').w = 'teddy bear'; }, /no space/],
    ['an article that is missing', (l) => { word(l, 'log').a = 'log'; }, /article/],
    ['a line that says another word', (l) => { word(l, 'log').a = 'a frog'; }, /another word/],
    ['a need with too few words', (l) => l.filter((x) => !x.does.includes('warm')), /only 0 words warm/],
    ['a need with too few easy words', (l) => l.filter((x) => !(x.does.includes('warm') && (book.words[x.w].stage <= 2))), /words that warm read at stage 2/],
  ])('%s fails', (_, change, error) => expect(wordErrors(change)).toMatch(error));
});

describe('the chapter', () => {
  it('is fine as it is', () => expect(chapterErrors(() => {})).toBe(''));
  it('carries the tagged words, and what a puzzle says aloud', () => {
    const { chapter } = buildChapter(copy(chapterFile), { words: book.words, read });
    const at = (id) => chapter.scenes.flatMap((s) => s.spots).find((s) => s.id === id);
    expect(at('w-river').clueWords[2].length).toBeGreaterThan(3);
    expect(at('w-trees').bands[5]).toMatchObject({ say: at('w-trees').say, silly: expect.any(Array) });
    expect(at('w-trees').bands[5].variants[0].clues[0].words[0]).toMatchObject({ word: 'It', stage: 0 });
  });
  it.each([
    ['a clue above its band', (c, at) => { at('w-river').clue[2] = 'The bridge is broken.'; }, /w-river.clue\[2\] reads at stage/],
    ['a word the reader does not know', (c, at) => { at('w-river').clue[5] = 'A xqz is here.'; }, /w-river.clue\[5\]/],
    ['a band that is missing', (c, at) => { delete at('w-river').clue[8]; }, /clue needs exactly the bands/],
    ['an idea above its band', (c, at) => { at('w-river').ideas[2][0] = 'bridge'; }, /"bridge" reads at stage \d+, above 2/],
    ['an idea that does not do it', (c, at) => { at('w-river').ideas[2][0] = 'ham'; }, /"ham" does not cross/],
    ['an idea that is not in the spell book', (c, at) => { at('w-river').ideas[2][0] = 'zeppelin'; }, /not in the spell book/],
    ['two ideas', (c, at) => { at('w-river').ideas[2].pop(); }, /3 different words/],
    ['a clue that names an answer', (c, at) => { at('w-river').clue[2] = 'Is it a log?'; }, /clue\[2\] names an answer: "log"/],
    ['a spoken line that names an answer', (c, at) => { at('w-bear').say = 'The bear wants pancakes.'; }, /say names an answer: "pancakes"/],
    ['three sentences at once', (c, at) => { at('w-river').say = 'It is wet. It is wide. It is cold.'; }, /3 sentences/],
    ['a need nobody knows', (c, at) => { at('w-river').needs = 'dig'; }, /needs must be/],
    ['an id used twice', (c, at) => { at('w-bear').id = 'w-river'; }, /used twice/],
    ['somebody unknown who talks', (c, at) => { at('w-start').lines[0].who = 'robot'; }, /who must be/],
    ['a puzzle with two answers', (c, at) => { at('w-trees').bands[2].variants[0].clues.pop(); }, /w-trees.bands\[2\].variants\[0\]/],
    ['a puzzle clue above its band', (c, at) => { at('w-trees').bands[2].variants[0].clues[0].text = 'It has a lamp in its crown.'; }, /clues\[0\] reads at stage/],
    ['a clue whose words and rule do not agree', (c, at) => { const x = at('w-trees').bands[2].variants[0].clues[0]; x.text = x.text.replace('lamp', 'drum'); }, /do not agree on "lamp"/],
    ['a code that does not spell its word', (c, at) => { at('c-code').bands[5].variants[0].door.reverse(); }, /the door reads/],
    ['a map without a way', (c, at) => { at('s-route').bands[5].variants[0].map.cards = 2; }, /no way to the castle/],
    ['too few variants', (c, at) => { at('s-route').bands[5].variants.pop(); }, /at least 4 variants/],
  ])('%s fails', (_, change, error) => expect(chapterErrors(change)).toMatch(error));

  describe('levels', () => {
    const levels = () => ({ scenes: Object.fromEntries(chapterFile.scenes.map((s) => [s.id, { spots: Object.fromEntries(s.spots.map((x, i) => [x.id, 500 + i * 900])) }])) });
    it('are merged in, with an x for every spot', () => {
      const r = buildChapter(copy(chapterFile), { words: book.words, read, levels: levels() });
      expect(r.errors).toEqual([]);
      expect(r.chapter.scenes[0].spots[1]).toMatchObject({ id: 'w-river', x: 1400 });
      expect(r.chapter.scenes[0].level.spots['w-river']).toBe(1400);
    });
    it('a spot without an x fails, and so does an x without a spot', () => {
      const l = levels();
      delete l.scenes.woods.spots['w-bear'];
      l.scenes.woods.spots['w-bees'] = 5;
      expect(chapterErrors(() => {}, { levels: l })).toMatch(/w-bear: the level of "woods" has no x[\s\S]*spot "w-bees"/);
    });
  });
});

it('words and rule of a clue speak of the same things', () => {
  expect(sameThing({ text: 'It has no bell.', rule: { not: { on: 'bell' } } })).toEqual([]);
  expect(sameThing({ text: 'It has a bell.', rule: { not: { on: 'bell' } } }).join()).toMatch(/"not"/);
  expect(sameThing({ text: 'It is red.', rule: { color: 'pink' } }, ['red', 'pink'])).toHaveLength(2);
});
it('a plural is not easier than its word: "gem" is pinned high, so "gems" is too', () => {
  const pinned = overrides.overrides.find((o) => o.stage > 8 && /^[a-z]+[^s]$/.test(o.word) && read(`${o.word}s`).words[0].via === 'decode');
  expect(read(`${pinned.word}s`).stage).toBeGreaterThanOrEqual(pinned.stage);
});
it('the bands are the ones the chapter is written for', () => expect(BANDS).toEqual([2, 5, 8]));
