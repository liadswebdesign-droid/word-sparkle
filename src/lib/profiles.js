// Players on this device: ws:profiles = [{id, name, created}], at most MAX_PROFILES. Each girl's own data lives
// under profileStore(id) (lib/store.js); her avatar recipe (v2, src/avatar/recipe.js) is the key 'recipe'.
// Only a short nickname is stored (PLAN constraint 10), never a full name.
import { get, set, profileStore, removeProfileData } from './store.js';
import { PARTS_V2, normalizeRecipeV2 } from '../avatar/recipe.js';

export const MAX_PROFILES = 4;
export const NAME_MAX = 12;

/** A typed nickname -> what is stored: trimmed, inner runs of spaces collapsed, at most NAME_MAX characters. */
export const cleanName = (name) => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);

export function listProfiles() {
  const list = get('profiles', []);
  return Array.isArray(list)
    ? list.filter((p) => p && typeof p.id === 'string').map((p) => ({ ...p, name: typeof p.name === 'string' ? p.name : '' }))
    : [];
}
export const getProfile = (id) => listProfiles().find((p) => p.id === id) || null;
export const canAddProfile = () => listProfiles().length < MAX_PROFILES;

/** A random but always-valid v2 look, with the happy face; the Closet lets her restyle it. */
export function randomRecipe(random = Math.random) {
  const one = (list) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];
  return normalizeRecipeV2({
    v: 2,
    skin: one(PARTS_V2.skins),
    hair: one(PARTS_V2.hairs),
    hairColor: one(PARTS_V2.hairColors),
    outfit: one(PARTS_V2.outfits),
    face: PARTS_V2.faces.includes('happy') ? 'happy' : PARTS_V2.faces[0],
    pet: null,
  });
}

/** Adds a player and her first look. Returns the new profile, or null (empty name or already MAX_PROFILES). */
export function addProfile(name, { random = Math.random, now = Date.now() } = {}) {
  const clean = cleanName(name);
  const list = listProfiles();
  if (!clean || list.length >= MAX_PROFILES) return null;
  const id = 'p' + now.toString(36) + Math.floor(random() * 1e6).toString(36);
  const profile = { id, name: clean, created: now };
  set('profiles', [...list, profile]);
  profileStore(id).set('recipe', randomRecipe(random));
  return profile;
}

export function renameProfile(id, name) {
  const clean = cleanName(name);
  if (!clean) return false;
  set('profiles', listProfiles().map((p) => (p.id === id ? { ...p, name: clean } : p)));
  return true;
}

/** Removes the player and every key of hers (recipe, time, progress). */
export function deleteProfile(id) {
  set('profiles', listProfiles().filter((p) => p.id !== id));
  removeProfileData(id);
}

export const getRecipe = (id) => normalizeRecipeV2(profileStore(id).get('recipe', null));
export const setRecipe = (id, recipe) => profileStore(id).set('recipe', normalizeRecipeV2(recipe));
