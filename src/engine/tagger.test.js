import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { stageOf, stageOfText, createTagger, loadContentData, UndecodableWordError } from '../../scripts/tagger.mjs';

const stage = (w, o) => stageOf(w, o).stage;

describe('tagger: plan acceptance words', () => {
  it('cat 1, frog 2, ship 3, cake 4, jumped 5', () => {
    expect([stage('cat'), stage('frog'), stage('ship'), stage('cake'), stage('jumped')]).toEqual([1, 2, 3, 4, 5]);
  });
  it('night is stage 8: igh is UFLI 88, inside stage 8 (84-88) in the notes, not 9 as PLAN T3.1 guessed', () => {
    expect(stageOf('night')).toMatchObject({ stage: 8, via: 'decode', graphemes: ['n', 'igh', 't'] });
  });
  it('heart words read at their heart stage, not their spelling', () => {
    expect(stageOf('the')).toMatchObject({ stage: 0, via: 'heart' });
    expect(stageOf('said')).toMatchObject({ stage: 1, via: 'heart' });
    expect(stageOf('two')).toMatchObject({ stage: 2, via: 'heart' }); // spelling alone would say 1
  });
  it('every heart word in stages.json tags at exactly its stage', () => {
    for (const s of loadContentData().stages) for (const h of s.heart) expect([h, stage(h)]).toEqual([h, s.stage]);
  });
});

describe('tagger: capitals and punctuation', () => {
  it('"Cat!", "CAT" and "cat" are the same word', () => {
    expect(stageOf('Cat!')).toEqual(stageOf('cat'));
    expect(stageOf('CAT')).toEqual(stageOf('cat'));
    expect(stageOf('"cat,"')).toEqual(stageOf('cat'));
  });
  it('contractions read by their parts; \'s reads with -s', () => {
    expect(stage("it's")).toBe(1);
    expect(stage("Sam's")).toBe(1);
    expect(stage("won’t")).toBe(10); // curly apostrophe too
    expect(stage("isn't")).toBe(10); // every other contraction reads by its parts, n't at stage 10
    expect(stageOf("don't").via).toBe('heart');
  });
  it("dialogue contractions are heart words from stage 3 (planner decision 2026-12-13); it's and let's stay at 1", () => {
    for (const w of ["I'm", "don't", "can’t", "you're", "I'll"]) expect([w, stageOf(w)]).toMatchObject([w, { stage: 3, via: 'heart' }]);
    expect([stage("it's"), stage("let's")]).toEqual([1, 1]);
    expect(stageOfText("I'm here, and I'll help.").stage).toBe(3);
  });
});

describe('tagger: nonsense words', () => {
  it('UFLI set-1 alien words decode at the blend stage', () => {
    expect(stageOf('blad', { nonsense: true })).toMatchObject({ stage: 2, via: 'decode' });
    expect(stageOf('fosp', { nonsense: true })).toMatchObject({ stage: 2, via: 'decode' });
    expect(stage('mip', { nonsense: true })).toBe(0);
    expect(stage('vesh', { nonsense: true })).toBe(3);
    expect(stage('moke', { nonsense: true })).toBe(4);
  });
  it('nonsense mode ignores heart words: "was" decodes by its letters', () => {
    expect(stageOf('was', { nonsense: true }).via).toBe('decode');
  });
});

describe('tagger: VCe vs CVC', () => {
  it.each([['cap', 1, 'cake', 4], ['kit', 1, 'kite', 4], ['hop', 1, 'home', 4], ['cut', 1, 'cute', 4], ['them', 3, 'these', 4]])(
    '%s %i / %s %i', (a, sa, b, sb) => {
      expect(stage(a)).toBe(sa);
      expect(stage(b)).toBe(sb);
    });
  it('the split digraph is one grapheme', () => {
    expect(stageOf('cake').graphemes).toEqual(['c', 'a_e', 'k']);
    expect(stageOf('these').graphemes).toEqual(['th', 'e_e', 's']);
  });
});

describe('tagger: syllable guards (each one once let a word read too early)', () => {
  it('digraphs are never split into blends', () => {
    expect([stage('ship'), stage('back'), stage('sing'), stage('lamb'), stage('badge'), stage('match')]).toEqual([3, 3, 3, 9, 6, 6]);
  });
  it('a silent e is never a syllable: care-ful, not ca-re-ful or ca-ref-ul', () => {
    expect(stage('careful')).toBe(11); // are /air/ is UFLI 112
    expect(stage('carefully')).toBe(11);
  });
  it('a vowel-initial syllable only after a coda that cannot move: pock-et, kitch-en', () => {
    expect([stage('pocket'), stage('chicken'), stage('kitchen')]).toEqual([5, 5, 5]);
  });
  it('vowel teams are not split into two syllables: rain is not ra-in', () => {
    expect([stage('rain'), stage('boat'), stage('team')]).toEqual([8, 8, 8]);
  });
  it('-tion / -ture stay one unit, soft c is stage 11, long VCC is stage 6', () => {
    expect([stage('picture'), stage('nation'), stage('city'), stage('ice'), stage('child'), stage('cold')]).toEqual([11, 11, 11, 4, 6, 6]);
  });
});

describe('tagger: endings', () => {
  it('-ed / -ing on an unchanged base are stage 5', () => {
    expect([stage('jumping'), stage('rested'), stage('yelled'), stage('fishes')]).toEqual([5, 5, 5, 5]);
  });
  it('doubling and drop-e are stage 10 (UFLI 107-108)', () => {
    expect(stageOf('hopped')).toMatchObject({ stage: 10, features: ['doubling'] });
    expect(stageOf('hopping').stage).toBe(10);
    expect(stageOf('hoping')).toMatchObject({ stage: 10, features: ['drop-e'] });
    expect(stageOf('hoped').stage).toBe(10);
  });
  it('-s plural keeps the base stage', () => {
    expect([stage('cats'), stage('cakes'), stage('ships')]).toEqual([1, 4, 3]);
  });
});

describe('tagger: fails loudly', () => {
  it('a word with no valid segmentation throws, never stage 0', () => {
    expect(() => stageOf('hmm')).toThrow(UndecodableWordError);
    expect(() => stageOf('pfft')).toThrow(/cannot be read at any stage/);
    expect(() => stageOf('!!')).toThrow(UndecodableWordError);
    expect(() => stageOf('5')).toThrow(/digits/);
  });
  it('a capitalised word mid-sentence must be a declared name', () => {
    expect(() => stageOfText('Look at Siobhan go.')).toThrow(UndecodableWordError);
    expect(() => stageOfText('Look, Pam!')).toThrow(/looks like a name/);
    const t = createTagger({ ...loadContentData(), names: ['Pam'] });
    expect(t.stageOfText('Look, Pam!')).toMatchObject({ stage: 1 });
    expect(t.stageOf('Pam').via).toBe('name');
  });
  it('a sentence start, an opening quote and "I" are not names', () => {
    expect(stageOfText('Sam sat. "Look at the cat," I said.').stage).toBe(1);
    // the notes' stage-0 sample has a name mid-sentence, so it needs Pam declared
    expect(() => stageOfText('Sam sat. I am Pam.')).toThrow(/"Pam"/);
    expect(createTagger({ ...loadContentData(), names: ['Pam'] }).stageOfText('Sam sat. I am Pam. I sit in a pit!').stage).toBe(0);
  });
  it('one error lists every bad word', () => {
    try {
      stageOfText('The hmm and the pfft.');
      throw new Error('should have thrown');
    } catch (e) {
      expect(e.words.map((w) => w.word)).toEqual(['hmm', 'pfft']);
    }
  });
  it('data that disagrees with the parser stops the tagger at load', () => {
    const data = loadContentData();
    const stages = data.stages.map((s) => ({ ...s, graphemes: s.graphemes.filter((g) => g !== 'sh') }));
    expect(() => createTagger({ ...data, stages })).toThrow(/parser unit "sh" is not declared/);
    expect(() => createTagger({ ...data, overrides: [{ word: 'cow', stage: 9 }] })).toThrow(/bad override/);
  });
});

describe('tagger: text', () => {
  it('stageOfText is the max over its words', () => {
    const r = stageOfText('The red hen got wet. Can a big dog dig? Yes, it can!'); // the notes' stage-1 sample
    expect(r.stage).toBe(1);
    expect(r.words.find((w) => w.word === 'The')).toMatchObject({ stage: 0, via: 'heart' });
  });
  it('the notes\' sample sentences tag at their stage or below', () => {
    const t = createTagger({ ...loadContentData(), names: ['Fran', 'Brad', 'Chad', 'Beth'] });
    expect(t.stageOfText('Fran and Brad swim fast. The frog jumps on a flat log.').stage).toBe(2);
    expect(t.stageOfText('Chad and Beth fish from the dock.').stage).toBe(3);
    expect(() => stageOfText('Chad and Beth fish from the dock.')).toThrow(/"Beth" \(looks like a name/);
  });
});

describe('engine modules never touch localStorage directly', () => {
  it.each(['learner.js', 'history.js', 'days.js'])('%s', (f) => {
    const src = readFileSync(new URL(`./${f}`, import.meta.url), 'utf8');
    expect(src).not.toMatch(/localStorage|sessionStorage|indexedDB/);
  });
});
