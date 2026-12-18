import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bulk, looksLeft, thingArt } from './art.js';
import { WORDS } from './data.js';
import { DRAWINGS } from './drawings.js';
import PAINTED from './painted.json';
import { wrap } from './view.js';

const artOf = (w, o) => thingArt(w, WORDS[w], o);

describe('the pictures of typed words', () => {
  it('a thing whose emoji shows something else is drawn, and every drawing has a word', () => {
    for (const w of ['floatie', 'spring', 'glowstick', 'whistle', 'escalator']) expect(artOf(w).src, w).toMatch(/^data:image\/svg/);
    for (const w of Object.keys(DRAWINGS)) {
      expect(WORDS[w], w).toBeTruthy();
      expect(artOf(w).w, w).toBe(DRAWINGS[w][0]); // so no painted picture goes before it: then the drawing would be dead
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
  it('a painted picture goes before all of them, with its true shape', () => {
    expect(artOf('blanket')).toMatchObject({ src: expect.stringMatching(/adv-blanket\.webp$/), w: PAINTED['adv-blanket'][0], h: PAINTED['adv-blanket'][1] });
    expect(artOf('ladder').src).toMatch(/adv-ladder\.webp$/); // a short one, on a card
    expect(artOf('airplane').src).toMatch(/adv-plane\.webp$/);
  });
  it('every painted picture is in the game, and each has its size', () => {
    const files = readdirSync(new URL('../../public/art/', import.meta.url)).filter((f) => /^adv-.*\.webp$/.test(f) && !/-(far|near|arch)\.webp$/.test(f)).map((f) => f.slice(0, -5));
    expect(Object.keys(PAINTED).sort()).toEqual(files.sort());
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

  it('what carries her looks where she goes: an emoji that looks left is turned round, a painted one never', () => {
    const left = (word) => looksLeft(artOf(word));
    expect(['crocodile', 'horse', 'hippo'].filter((w) => !left(w))).toEqual([]);
    expect(['whale', 'dolphin', 'swan', 'helicopter', 'rocket', 'dragon', 'boat'].filter(left)).toEqual([]);
  });
  it('the background covers the left edge, also when the camera looks left of the start', () => {
    for (const x of [-500, -1, 0, 1, 4799, 4801]) {
      expect(wrap(x, 4800)).toBeGreaterThanOrEqual(0); // it is moved left by this much, never right
      expect(wrap(x, 4800)).toBeLessThan(4800);
    }
  });
});
