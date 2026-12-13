import { describe, expect, it } from 'vitest';
import { defaultRecipe, normalizeRecipe, parse, serialize, splitEyes } from './recipe.js';
import { Body } from './parts/body.js';
import { EXPRESSIONS, Face } from './parts/expressions.js';
import { EYE_STYLES } from './parts/eyes.js';
import { HAIRS } from './parts/hair.js';
import { BOTTOMS, SHOES, TOPS } from './parts/outfits.js';

const full = {
  v: 1, skin: 'espresso', eyes: 'lashes-violet', hair: 'buns', hairColor: 'unicorn',
  top: 'hoodie', bottom: 'shorts', shoes: 'sneakers', acc: [], pet: 'kitten',
};

describe('avatar recipe', () => {
  it('round-trips through serialize and parse unchanged', () => {
    expect(parse(serialize(full))).toEqual(full);
    expect(parse(serialize(defaultRecipe))).toEqual({ ...defaultRecipe, acc: [] });
  });

  it('falls back to the default for unknown part ids', () => {
    const r = normalizeRecipe({ ...full, skin: 'green', hair: 'mohawk', hairColor: 'neon', top: 'cape', bottom: 'kilt', shoes: 'skates' });
    expect(r).toMatchObject({
      skin: defaultRecipe.skin, hair: defaultRecipe.hair, hairColor: defaultRecipe.hairColor,
      top: defaultRecipe.top, bottom: defaultRecipe.bottom, shoes: defaultRecipe.shoes,
    });
    expect(r.eyes).toBe('lashes-violet');
  });

  it('fixes each half of the eyes field on its own', () => {
    expect(splitEyes('sparkly-violet')).toEqual({ style: 'round', color: 'violet' });
    expect(splitEyes('lashes-orange')).toEqual({ style: 'lashes', color: 'brown' });
    expect(normalizeRecipe({ eyes: 42 }).eyes).toBe(defaultRecipe.eyes);
  });

  it('fills missing fields and drops unknown accessories', () => {
    const r = normalizeRecipe({ skin: 'pearl', acc: ['no-such-hat', 7] });
    expect(r).toEqual({ ...defaultRecipe, skin: 'pearl', acc: [], pet: null });
  });

  it('never throws on damaged input', () => {
    for (const bad of [null, undefined, 3, 'x', [], '{"v":1']) {
      expect(normalizeRecipe(bad)).toEqual({ ...defaultRecipe, acc: [] });
    }
    expect(parse('{not json')).toEqual({ ...defaultRecipe, acc: [] });
    expect(parse('null')).toEqual({ ...defaultRecipe, acc: [] });
  });
});

describe('avatar parts', () => {
  const ctx = { id: (k) => `t-${k}` };
  it('every part and expression draws without throwing', () => {
    expect(Body(ctx)).toBeTruthy();
    for (const hair of Object.values(HAIRS)) { expect(hair.back(ctx)).toBeTruthy(); expect(hair.front(ctx)).toBeTruthy(); }
    for (const part of [...Object.values(TOPS), ...Object.values(BOTTOMS), ...Object.values(SHOES)]) {
      expect(part.draw(ctx)).toBeTruthy();
      expect(part.color).toMatch(/^#[0-9A-F]{6}$/i);
    }
    for (const style of EYE_STYLES) for (const e of [...EXPRESSIONS, 'unknown']) expect(Face(ctx, style, e)).toBeTruthy();
  });
});
