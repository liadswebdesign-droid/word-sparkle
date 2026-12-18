import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PAINTED, bulk, looksLeft, thingArt } from './art.js';
import { WORDS } from './data.js';
import { DRAWINGS } from './drawings.js';

const artOf = (w, o) => thingArt(w, WORDS[w], o);

describe('the pictures of typed words', () => {
  it('a thing whose emoji shows something else is drawn, and every drawing has a word', () => {
    for (const w of ['blanket', 'floatie', 'pole', 'ladder', 'spring', 'steps', 'glowstick', 'whistle', 'hammock']) expect(artOf(w).src, w).toMatch(/^data:image\/svg/);
    for (const w of Object.keys(DRAWINGS)) {
      expect(WORDS[w], w).toBeTruthy();
      expect(artOf(w).w).toBe(DRAWINGS[w][0]);
      expect(artOf(w).seat).toBeLessThan(1);
    }
  });
  it('an older picture of the game goes before the emoji, with its true shape, and its file is there', () => {
    expect(artOf('puppy').src).toMatch(/art\/pet-puppy\.webp$/);
    expect(artOf('rug')).toMatchObject({ w: 871, h: 444 });
    for (const w of Object.keys(WORDS)) {
      const file = artOf(w).src?.match(/art\/(.*)$/)?.[1];
      if (file) expect(existsSync(new URL(`../../public/art/${file}`, import.meta.url)), w).toBe(true);
    }
  });
  it('a painted picture goes before all of them', () => {
    const entry = { ...WORDS.blanket, art: 'adv-blanket' };
    expect(thingArt('blanket', entry).src).toMatch(/^data:/);
    PAINTED.add('adv-blanket');
    expect(thingArt('blanket', entry).src).toMatch(/adv-blanket\.webp$/);
    PAINTED.delete('adv-blanket');
  });
  it('what lies over the river is as long as the river, and is itself', () => {
    for (const w of ['bridge', 'plank', 'ladder', 'rainbow', 'straw', 'rope', 'vine', 'ice']) {
      expect(WORDS[w].does, w).toContain('cross');
      expect(artOf(w, { w: 690 }), w).toMatchObject({ w: 690 });
    }
    expect(artOf('ladder', { h: 400 }).h).toBe(400); // and at a wall the ladder stands
  });
  it('an elephant is bigger than a key, and a mouse is smaller', () => {
    expect(bulk('elephant')).toBeGreaterThan(1.5);
    expect(bulk('key')).toBe(1);
    expect(bulk('mouse')).toBeLessThan(1);
  });

  it('what carries her looks where she goes: a whale and a swan are turned round, a rocket is not', () => {
    const left = (word) => looksLeft(thingArt(word, WORDS[word]));
    expect(['whale', 'dolphin', 'turtle', 'swan', 'helicopter'].filter((w) => !left(w))).toEqual([]);
    expect(['rocket', 'jet', 'dragon', 'boat'].filter(left)).toEqual([]);
  });
});
