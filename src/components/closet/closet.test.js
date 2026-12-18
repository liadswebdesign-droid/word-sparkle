import { describe, expect, it } from 'vitest';
import { canRedo, canUndo, change, redo, startHistory, undo } from './history.js';
import { CATEGORIES, WEAR_WORDS, itemsOf, saveLook, wear, wordOf } from './catalog.js';
import { PARTS_V2, WEAR_SLOTS, defaultRecipeV2, normalizeRecipeV2 } from '../../avatar/recipe.js';
import { addProfile, getRecipe } from '../../lib/profiles.js';
import { profileStore } from '../../lib/store.js';

const cat = (id) => CATEGORIES.find((c) => c.id === id);

describe('closet undo/redo', () => {
  const a = { ...defaultRecipeV2, hair: 'bob' };
  const b = { ...a, hairColor: 'unicorn' };
  const c = { ...b, outfit: 'witch' };

  it('steps back and forward through the looks', () => {
    let h = startHistory(a);
    expect(canUndo(h) || canRedo(h)).toBe(false);
    h = change(change(h, b), c);
    expect(h.present).toEqual(c);
    h = undo(h);
    expect(h.present).toEqual(b);
    expect(canRedo(h)).toBe(true);
    h = undo(h);
    expect(h.present).toEqual(a);
    expect(canUndo(h)).toBe(false);
    expect(undo(h)).toBe(h); // nothing left to undo: unchanged
    h = redo(redo(h));
    expect(h.present).toEqual(c);
    expect(redo(h)).toBe(h);
  });

  it('a new change after undo drops the redo branch', () => {
    let h = undo(change(change(startHistory(a), b), c));
    h = change(h, { ...b, face: 'giggle' });
    expect(canRedo(h)).toBe(false);
    expect(undo(h).present).toEqual(b);
  });

  it('tapping the item she already wears is not a step', () => {
    const h = change(startHistory(a), { ...a });
    expect(canUndo(h)).toBe(false);
  });
});

describe('closet catalog', () => {
  it('has the five basic categories and the eight wearable tabs, each with a spoken name, covering every recipe field but pet', () => {
    expect(CATEGORIES.map((c) => c.field)).toEqual(['skin', 'hair', 'hairColor', 'outfit', 'top', 'face',
      'hat', 'glasses', 'vest', 'pants', 'shoes', 'necklace', 'bracelets']);
    for (const c of CATEGORIES) expect(c.say).toBeTruthy();
  });

  it('never hides a basic: every skin, hairstyle, hair colour, outfit and face is offered', () => {
    expect(itemsOf(cat('skin'))).toEqual(PARTS_V2.skins);
    expect(itemsOf(cat('hair'))).toEqual(PARTS_V2.hairs);
    expect(itemsOf(cat('hairColor'))).toEqual(PARTS_V2.hairColors);
    expect(itemsOf(cat('outfit'))).toEqual(PARTS_V2.outfits);
    expect(itemsOf(cat('face'))).toEqual(PARTS_V2.faces);
    expect(PARTS_V2.outfits).toHaveLength(6);
    expect(PARTS_V2.hairColors).toContain('unicorn');
  });

  it('wearing an item changes only that field and stays a valid v2 recipe', () => {
    const look = { ...defaultRecipeV2, skin: 'cocoa' };
    expect(wear(look, cat('hairColor'), 'unicorn')).toEqual({ ...look, hairColor: 'unicorn' });
    expect(wear(look, cat('outfit'), 'no-such-outfit')).toEqual({ ...look, outfit: defaultRecipeV2.outfit });
  });

  it('✓ saves a normalised v2 recipe for that girl only', () => {
    const me = addProfile('Juno').id;
    const sister = addProfile('Pip').id;
    const before = getRecipe(sister);
    const stored = saveLook(me, { skin: 'espresso', hair: 'buns', hairColor: 'unicorn', outfit: 'witch', face: 'giggle', junk: 1, v: 9 });
    // no hat key + the witch outfit: the witch hat stays on (the pre-slot recipe migration, avatar/wear.test.js)
    const want = { v: 2, skin: 'espresso', hair: 'buns', hairColor: 'unicorn', outfit: 'witch', face: 'giggle',
      hat: 'witch', glasses: null, vest: null, top: null, pants: null, shoes: null, necklace: null, bracelets: null, pet: null };
    expect(stored).toEqual(want);
    expect(profileStore(me).get('recipe', null)).toEqual(want); // the stored JSON itself, not just the read-back
    expect(normalizeRecipeV2(profileStore(me).get('recipe', null))).toEqual(want);
    expect(getRecipe(sister)).toEqual(before);
  });
});

describe('closet words', () => {
  it('every wearable piece in the manifest has a short lowercase word, and no word is left over', () => {
    for (const slot of WEAR_SLOTS) {
      expect(Object.keys(WEAR_WORDS[slot]).sort()).toEqual([...PARTS_V2[slot]].sort());
      for (const id of PARTS_V2[slot]) {
        const w = wordOf(cat(slot), id);
        expect(w).toMatch(/^[a-z]+([ -][a-z]+)?$/); // one or two words, lowercase
      }
      expect(wordOf(cat(slot), null)).toMatch(/^no [a-z]+$/);
    }
  });

  it('shows no word on the tiles of skin, hair, hair colour, outfits and faces', () => {
    for (const id of ['skin', 'hair', 'hairColor', 'outfit', 'face']) expect(wordOf(cat(id), cat(id).items[0])).toBeNull();
  });
});
