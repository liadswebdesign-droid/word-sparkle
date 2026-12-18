import { describe, expect, it } from 'vitest';
import { itemWords } from './itemwords.js';

describe('itemWords', () => {
  it('the word an item is about, whatever the game', () => {
    expect(itemWords({ game: 'read-pick', text: 'Frog!' })).toEqual(['frog']);
    expect(itemWords({ game: 'hear-pick', answer: 'frog' })).toEqual(['frog']);
    expect(itemWords({ game: 'riddle', answer: 'a frog' })).toEqual(['frog']);
    expect(itemWords({ game: 'trap', text: 'They sat.', answer: "They're" })).toEqual(["they're"]);
    expect(itemWords({ game: 'hink-pink', answer: 'crab cab' })).toEqual(['crab', 'cab']);
    expect(itemWords({ game: 'chain', words: ['flag', 'flap'] })).toEqual(['flag', 'flap']);
  });
  it('nothing for a text of more words', () => {
    expect(itemWords({ game: 'read-pick', text: 'The frog sat.' })).toEqual([]);
    expect(itemWords({ game: 'silly', sentences: ['A frog sat.'] })).toEqual([]);
    expect(itemWords({ id: 'w1', kind: 'real' })).toEqual([]);
  });
});
