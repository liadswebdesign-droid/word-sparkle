import { describe, it, expect } from 'vitest';
import { alignGraphemes, splitWord, tilesOf, tokenize, wordInfos } from './graphemes.js';

const idx = (spans) => spans.map((s) => `${s.g}:${s.idx.join('')}`);

describe('graphemes -> letters', () => {
  it('aligns the build\'s tokens, split digraphs included', () => {
    expect(idx(alignGraphemes('ship', ['sh', 'i', 'p']))).toEqual(['sh:01', 'i:2', 'p:3']);
    expect(idx(alignGraphemes('cake', ['c', 'a_e', 'k']))).toEqual(['c:0', 'a_e:13', 'k:2']);
    expect(idx(alignGraphemes('sits', ['s', 'i', 't', '-s']))).toEqual(['s:0', 'i:1', 't:2', '-s:3']);
    expect(idx(alignGraphemes('hopped', ['h', 'o', 'p', '-ed']))).toEqual(['h:0', 'o:1', 'p:23', '-ed:45']);
    expect(idx(alignGraphemes('hoping', ['h', 'o_e', 'p', '-ing']))).toEqual(['h:0', 'o_e:1', 'p:2', '-ing:345']);
    expect(alignGraphemes('ship', ['s', 'x'])).toBeNull();
  });

  it('splits untagged words greedily, with the vowel-consonant-e rule', () => {
    expect(idx(splitWord('chop'))).toEqual(['ch:01', 'o:2', 'p:3']);
    expect(idx(splitWord('kite'))).toEqual(['k:0', 'i_e:13', 't:2']);
    expect(idx(splitWord('frog'))).toEqual(['f:0', 'r:1', 'o:2', 'g:3']);
  });

  it('a digraph shares one tile; a split digraph keeps two tiles', () => {
    expect(tilesOf('chip').map((t) => t.text)).toEqual(['ch', 'i', 'p']);
    expect(tilesOf('cake').map((t) => t.text)).toEqual(['c', 'a', 'k', 'e']);
  });

  it('tokenizes like the tagger: punctuation outside the word, ___ as a gap', () => {
    const t = tokenize('I ___ a dog.');
    expect(t.map((x) => [x.word, x.gap, x.wi])).toEqual([['I', false, 0], ['', true, -1], ['a', false, 1], ['dog', false, 2]]);
    expect(t[3].post).toBe('.');
    const w = wordInfos('The cake.', [{ word: 'The', via: 'heart', graphemes: ['th', 'e'] }, { word: 'cake', via: 'decode', graphemes: ['c', 'a_e', 'k'], tricky: 'a_e' }]);
    expect(w[1].tricky).toBe('a_e');
    expect(w[0].via).toBe('heart');
  });
});
