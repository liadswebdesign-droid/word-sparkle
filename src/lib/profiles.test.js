import { describe, expect, it } from 'vitest';
import { MAX_PROFILES, addProfile, cleanName, deleteProfile, getRecipe, listProfiles, randomRecipe, renameProfile } from './profiles.js';
import { profileStore } from './store.js';
import { PARTS_V2, normalizeRecipeV2 } from '../avatar/recipe.js';

describe('profiles', () => {
  it('adds up to 4 players with a valid random look, renames and deletes with all her data', () => {
    let seed = 0.13;
    const random = () => (seed = (seed * 9301 + 0.49297) % 1);
    const ids = [];
    for (let i = 0; i < MAX_PROFILES; i++) ids.push(addProfile(`  Girl   ${i}  `, { random, now: 1000 + i }).id);
    expect(addProfile('Fifth')).toBe(null);
    expect(addProfile('   ')).toBe(null);
    expect(listProfiles().map((p) => p.name)).toEqual(['Girl 0', 'Girl 1', 'Girl 2', 'Girl 3']);
    for (const id of ids) {
      const r = getRecipe(id);
      expect(normalizeRecipeV2(r)).toEqual(r);
      expect(r.face).toBe('happy');
    }
    profileStore(ids[0]).set('sparkles', 3);
    expect(renameProfile(ids[0], 'Star')).toBe(true);
    expect(listProfiles()[0].name).toBe('Star');
    deleteProfile(ids[0]);
    expect(listProfiles()).toHaveLength(3);
    expect(profileStore(ids[0]).get('sparkles', 0)).toBe(0);
    expect(profileStore(ids[0]).get('recipe', null)).toBe(null);
  });

  it('random looks use only ids from the manifest', () => {
    for (let i = 0; i < 50; i++) {
      const r = randomRecipe();
      expect(PARTS_V2.skins).toContain(r.skin);
      expect(PARTS_V2.hairs).toContain(r.hair);
      expect(PARTS_V2.outfits).toContain(r.outfit);
    }
    expect(cleanName('Abcdefghijklmnop')).toHaveLength(12);
  });
});
