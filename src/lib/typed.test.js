import { describe, expect, it } from 'vitest';
import content from '../gen/content.json';
import { isTyped, typedPart } from './typed.js';

describe('which items are typed', () => {
  it('takes the article off the answer', () => {
    expect(typedPart('a glove')).toBe('glove');
    expect(typedPart('an ant')).toBe('ant');
    expect(typedPart('the library')).toBe('library');
    expect(typedPart('a')).toBe('a');
    expect(typedPart('another')).toBe('another');
  });
  it('never nonsense, a placement probe, a single letter or a phrase', () => {
    const base = { game: 'hear-pick', kind: 'real', answer: 'ship' };
    expect(isTyped(base)).toBe(true);
    expect(isTyped({ ...base, kind: 'nonsense' })).toBe(false);
    expect(isTyped({ ...base, placement: true })).toBe(false);
    expect(isTyped({ ...base, answer: 'm' })).toBe(false);
    expect(isTyped({ ...base, game: 'riddle', answer: 'all of them' })).toBe(false);
    expect(isTyped({ ...base, game: 'hink-pink', answer: 'big pig' })).toBe(true);
    expect(isTyped({ ...base, game: 'read-pick' })).toBe(false);
  });
  it('every stage from 1 up has plenty to type', () => {
    for (let s = 1; s <= 11; s++) expect(content.items.filter((i) => i.stage === s && isTyped(i)).length).toBeGreaterThanOrEqual(20);
  });
});
