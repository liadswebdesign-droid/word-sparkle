import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import manifest from './manifest.json';
import { avatarLayers, defaultRecipe, defaultRecipeV2, normalizeRecipe, normalizeRecipeV2, PARTS_V2, parse, serialize } from './recipe.js';

const PUBLIC = fileURLToPath(new URL('../../public/', import.meta.url));

describe('route-C recipe (v2)', () => {
  const full = { v: 2, skin: 'espresso', hair: 'braids', hairColor: 'mint', outfit: 'witch', face: 'giggle',
    hat: 'witch', glasses: null, vest: null, top: null, pants: null, shoes: null, necklace: null, bracelets: null, pet: 'kitten' };

  it('round-trips through serialize and parse unchanged', () => {
    for (const r of [full, defaultRecipeV2]) expect(parse(serialize(r))).toEqual(normalizeRecipeV2(r));
    expect(parse(serialize(full))).toEqual(full);
  });

  it('falls back to the default for unknown part ids, field by field', () => {
    const r = normalizeRecipe({ ...full, skin: 'green', hair: 'mohawk', hairColor: 'neon', outfit: 'cape', face: 'angry' });
    expect(r).toEqual({ ...defaultRecipeV2, pet: 'kitten', hat: 'witch' }); // a valid worn piece is kept
    expect(normalizeRecipeV2({ ...full, hat: 'crown-of-x', shoes: 'stilts' })).toEqual({ ...full, hat: null, shoes: null });
    expect(normalizeRecipeV2({ v: 2, hair: 'bob' })).toEqual({ ...defaultRecipeV2, hair: 'bob' });
  });

  it('never throws on damaged input', () => {
    for (const bad of [null, undefined, 3, 'x', [], { v: 2, skin: 7, pet: '' }]) {
      expect(normalizeRecipeV2(bad)).toEqual(defaultRecipeV2);
    }
    expect(parse('{"v":2, "skin":')).toEqual({ ...defaultRecipe, acc: [] }); // broken JSON -> the v1 default
  });

  it('keeps v1 recipes parsing as v1', () => {
    const v1 = { ...defaultRecipe, skin: 'pearl', acc: [] };
    expect(parse(serialize(v1))).toEqual(v1);
  });

  it('reads a v1 recipe into v2 by field name where the ids match', () => {
    const r = normalizeRecipeV2({ ...defaultRecipe, skin: 'cocoa', hair: 'buns', hairColor: 'lilac' });
    expect(r).toMatchObject({ v: 2, skin: 'cocoa', hair: 'buns', hairColor: 'lilac', outfit: defaultRecipeV2.outfit });
  });
});

describe('route-C manifest', () => {
  it('has the wardrobe v1 counts', () => {
    expect(PARTS_V2.skins.length).toBeGreaterThanOrEqual(8);
    expect(PARTS_V2.hairs.length).toBe(5);
    expect(PARTS_V2.hairColors.length).toBeGreaterThanOrEqual(8);
    expect(PARTS_V2.outfits.length).toBe(6);
    expect(PARTS_V2.faces).toEqual(expect.arrayContaining(['happy', 'oops', 'giggle']));
  });

  it('every part in the manifest has a non-empty file', () => {
    const kinds = new Set(manifest.order);
    for (const p of manifest.parts) {
      expect(kinds.has(p.kind), `${p.kind} is in the draw order`).toBe(true);
      const path = PUBLIC + p.file;
      expect(existsSync(path), path).toBe(true);
      expect(statSync(path).size).toBeGreaterThan(0);
    }
  });

  it('every layer is drawn on the shared canvas (a hat may only extend it upwards)', () => {
    const { width, height } = manifest.canvas;
    for (const p of manifest.parts) {
      const b = readFileSync(PUBLIC + p.file);
      expect(b.toString('latin1', 12, 16), `${p.file} is extended WebP`).toBe('VP8X');
      const w = 1 + b.readUIntLE(24, 3);
      const h = 1 + b.readUIntLE(27, 3);
      expect([w, h], p.file).toEqual([width, p.height ?? height]);
      if (p.top) expect(p.height + p.top, p.file).toBe(height);
    }
  });

  it('every skin, hairstyle x colour and expression is complete', () => {
    const has = (kind, id, colour) => manifest.parts.some((p) => p.kind === kind && p.id === id && p.colour === colour);
    for (const s of PARTS_V2.skins) for (const f of PARTS_V2.faces) expect(has('face', f, s), `face ${f} ${s}`).toBe(true);
    for (const h of PARTS_V2.hairs) for (const c of PARTS_V2.hairColors) expect(has('hair-front', h, c), `${h} ${c}`).toBe(true);
  });

  it('any recipe gives base, outfit, face and front hair in draw order', () => {
    for (const skin of PARTS_V2.skins) for (const outfit of PARTS_V2.outfits) {
      const kinds = avatarLayers({ v: 2, skin, outfit, hair: 'bob', hairColor: 'sky' }, 'oops').map((l) => l.kind);
      expect(kinds).toEqual(expect.arrayContaining(['base', 'outfit', 'face', 'hair-front']));
      expect(kinds).toEqual(manifest.order.filter((k) => kinds.includes(k)));
    }
    expect(avatarLayers(full(), 'no-such-face').find((l) => l.kind === 'face').file).toContain('face-giggle-');
  });

  it('splits into her legs and the rest of her (she sits): every layer is in one of them, only the base in both', () => {
    const looks = [{ outfit: 'witch', hat: 'witch' }, { outfit: 'pyjamas' }, { outfit: 'hoodie', pants: 'jeans', shoes: 'skates', vest: 'denim' }];
    for (const look of looks) {
      const r = { ...full(), ...look };
      const kinds = (part) => avatarLayers(r, 'happy', { blink: true, part }).map((l) => l.kind);
      const [all, body, legs] = [kinds(), kinds('body'), kinds('legs')];
      expect(new Set([...body, ...legs])).toEqual(new Set(all));
      expect(body.filter((k) => legs.includes(k))).toEqual(['base']);
      expect(legs).toContain(look.shoes ? 'shoes' : 'outfit-feet');
      expect(body).toEqual(expect.arrayContaining(['outfit', 'face', 'blink', 'hair-front']));
    }
  });
});

function full() {
  return { v: 2, skin: 'pearl', hair: 'wavy', hairColor: 'ginger', outfit: 'hoodie', face: 'giggle' };
}
