import { describe, it, expect } from 'vitest';
import { existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SCENES, NEUTRAL_SCENE, sceneOfZone, sceneOfItem } from './scenes.js';
import { PLACES } from './places.js';

const art = (f) => fileURLToPath(new URL(`../../public/art/${f}`, import.meta.url));

describe('scenes', () => {
  it('gives every place on the map its own scene', () => {
    const ids = PLACES.map((p) => sceneOfZone(p.zone));
    expect(ids).toEqual(['book-tower', 'bun-hut', 'frog-pond', 'stage', 'magic-school', 'island-shop']);
    expect(new Set(ids).size).toBe(PLACES.length);
  });

  it('falls back to the town square above zone 5 and for unknown zones', () => {
    expect(sceneOfZone(6)).toBe(NEUTRAL_SCENE);
    expect(sceneOfZone(11)).toBe(NEUTRAL_SCENE);
    expect(sceneOfZone(undefined)).toBe(NEUTRAL_SCENE);
  });

  it('picks an item scene by its zone, then its stage, then her stage', () => {
    expect(sceneOfItem({ zone: 3, stage: 3 }, 0)).toBe('stage');
    expect(sceneOfItem({ stage: 1 }, 4)).toBe('bun-hut');
    expect(sceneOfItem(null, 4)).toBe('magic-school');
  });

  it('ships every scene picture, under the size budget', () => {
    for (const { src, label } of Object.values(SCENES)) {
      expect(existsSync(art(src)), src).toBe(true);
      expect(statSync(art(src)).size, src).toBeLessThan(250 * 1024);
      expect(label).toMatch(/^The [a-z ]+$/);
    }
  });
});
