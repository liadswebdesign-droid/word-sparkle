// What the closet offers: the categories of the rail, the items of each, and how a tap changes the look.
// PLAN constraint 7: the basic avatar creator is never locked. Every skin, hairstyle, hair colour, outfit and face in
// the manifest is a basic and is always shown.
import { PARTS_V2, normalizeRecipeV2 } from '../../avatar/recipe.js';
import { getRecipe, setRecipe } from '../../lib/profiles.js';

// `say` is the spoken name (the girls are early readers: the rail shows icons only). `preview` picks the tile art:
// 'skin' / 'hairColor' = a swatch circle; 'hair' / 'face' / 'outfit' = her own avatar wearing that item, cropped to
// `crop` (canvas fractions, y0 < 0 leaves room for the witch hat, which rises ~10.4 % above the canvas). `tall`:
// portrait tiles (1 : 1.3), so a whole-body outfit preview is not tiny.
export const CATEGORIES = [
  { id: 'skin', field: 'skin', say: 'Skin', items: PARTS_V2.skins, preview: 'swatch', burst: 0.42 },
  { id: 'hair', field: 'hair', say: 'Hair', items: PARTS_V2.hairs, preview: 'avatar', crop: { y0: -0.12, y1: 0.62 }, burst: 0.12 },
  { id: 'hairColor', field: 'hairColor', say: 'Hair color', items: PARTS_V2.hairColors, preview: 'swatch', burst: 0.12 },
  { id: 'outfit', field: 'outfit', say: 'Outfits', items: PARTS_V2.outfits, preview: 'avatar', tall: true, crop: { y0: -0.12, y1: 1 }, burst: 0.6 },
  { id: 'face', field: 'face', say: 'Face', items: PARTS_V2.faces, preview: 'avatar', crop: { y0: -0.12, y1: 0.48 }, burst: 0.24 },
];

/**
 * Reward hook: does she have this item? `itemId` is "<field>:<id>", e.g. "outfit:witch".
 * Always true for now. When reward items (PLAN T4.x) plug in, they go through here, and it must keep returning true
 * for every basic (closet.test.js checks that no basic is ever hidden).
 */
// eslint-disable-next-line no-unused-vars
export function isOwned(itemId) {
  return true;
}

/** The tiles of a category, in manifest order (skins come in their mixed order, never a light-to-dark ramp). */
export const itemsOf = (cat) => cat.items.filter((id) => isOwned(`${cat.field}:${id}`));

/** The look after tapping item `id` of `cat`: always a valid v2 recipe. */
export const wear = (look, cat, id) => normalizeRecipeV2({ ...look, [cat.field]: id });

/** ✓: stores the look (normalised by setRecipe) and returns what was stored. */
export function saveLook(profileId, look) {
  setRecipe(profileId, look);
  return getRecipe(profileId);
}
