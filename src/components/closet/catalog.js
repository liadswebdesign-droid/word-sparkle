// What the closet offers: the categories of the rail, the items of each, and how a tap changes the look.
// PLAN constraint 7: the basic avatar creator is never locked. Every skin, hairstyle, hair colour, outfit and face in
// the manifest is a basic and is always shown. The wearable pieces (hats ... bracelets) have 9 basics per slot and 3
// special pieces she earns or buys (lib/shop.js): those show with a price until she owns them.
import { PARTS_V2, WEAR_SLOTS, normalizeRecipeV2 } from '../../avatar/recipe.js';
import { getRecipe, setRecipe } from '../../lib/profiles.js';
import { canWear, wearItem } from '../../lib/shop.js';

// `say` is the spoken name (the girls are early readers: the rail shows icons only). `preview` picks the tile art:
// 'skin' / 'hairColor' = a swatch circle; 'hair' / 'face' / 'outfit' = her own avatar wearing that item, cropped to
// `crop` (canvas fractions, y0 < 0 leaves room for the witch hat, which rises ~10.4 % above the canvas). `tall`:
// portrait tiles (1 : 1.3), so a whole-body outfit preview is not tiny.
// Wearable tabs: the first tile (id null) takes the piece off; tapping the piece she wears takes it off too. Crops
// zoom on where the piece sits (bracelets keep both wrists in the tile).
const WEAR_TABS = {
  hat: { say: 'Hats', crop: { y0: -0.12, y1: 0.5 }, burst: 0.05 },
  glasses: { say: 'Glasses', crop: { y0: 0.08, y1: 0.44 }, burst: 0.28 },
  vest: { say: 'Vests', crop: { y0: 0.36, y1: 0.74 }, burst: 0.52 },
  pants: { say: 'Pants', crop: { y0: 0.5, y1: 1 }, burst: 0.75 },
  shoes: { say: 'Shoes', crop: { y0: 0.7, y1: 1.01 }, burst: 0.92 },
  necklace: { say: 'Necklaces', crop: { y0: 0.34, y1: 0.62 }, burst: 0.45 },
  bracelets: { say: 'Bracelets', crop: { y0: 0.5, y1: 0.8 }, burst: 0.64 },
};

export const CATEGORIES = [
  { id: 'skin', field: 'skin', say: 'Skin', items: PARTS_V2.skins, preview: 'swatch', burst: 0.42 },
  { id: 'hair', field: 'hair', say: 'Hair', items: PARTS_V2.hairs, preview: 'avatar', crop: { y0: -0.12, y1: 0.62 }, burst: 0.12 },
  { id: 'hairColor', field: 'hairColor', say: 'Hair color', items: PARTS_V2.hairColors, preview: 'swatch', burst: 0.12 },
  { id: 'outfit', field: 'outfit', say: 'Outfits', items: PARTS_V2.outfits, preview: 'avatar', tall: true, crop: { y0: -0.12, y1: 1 }, burst: 0.6 },
  { id: 'face', field: 'face', say: 'Face', items: PARTS_V2.faces, preview: 'avatar', crop: { y0: -0.12, y1: 0.48 }, burst: 0.24 },
  ...WEAR_SLOTS.map((slot) => ({ id: slot, field: slot, ...WEAR_TABS[slot], items: [null, ...PARTS_V2[slot]], preview: 'avatar', wear: true })),
];

/** Every tile of a category, in manifest order (skins come in their mixed order, never a light-to-dark ramp). A
 *  wearable tab starts with the "none" tile (null). Nothing is ever hidden: a special piece she does not own yet is
 *  shown with its price (lockOf). */
export const itemsOf = (cat) => cat.items;

/** The shop entry that locks a tile for her ({id, price, label, ...}), or null when she may wear it now. Only special
 *  wearables can be locked; every basic returns null (closet.test.js). `storage` = her profileStore. */
export function lockOf(storage, cat, id) {
  if (!cat.wear || id == null || canWear(storage, cat.field, id)) return null;
  return wearItem(cat.field, id);
}

/** The look after tapping item `id` of `cat`: always a valid v2 recipe. */
export const wear = (look, cat, id) => normalizeRecipeV2({ ...look, [cat.field]: id });

/** A tap on a tile: wears it, or takes a worn piece off again (wearable tabs only). */
export const tapItem = (look, cat, id) => wear(look, cat, cat.wear && look[cat.field] === id ? null : id);

/** ✓: stores the look (normalised by setRecipe) and returns what was stored. */
export function saveLook(profileId, look) {
  setRecipe(profileId, look);
  return getRecipe(profileId);
}
