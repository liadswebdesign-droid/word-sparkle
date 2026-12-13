// The avatar recipe (PLAN.md T2.2): {v:1, skin, eyes, hair, hairColor, top, bottom, shoes, acc:[], pet}.
// `eyes` holds the eye style and colour together as "<style>-<colour>", e.g. "round-brown", so the schema keeps its
// one field. Anything missing or unknown falls back to the default, so an old or damaged recipe never crashes.
import { EYE_COLORS, EYE_STYLES } from './parts/eyes.js';
import { HAIR_COLORS, HAIRS } from './parts/hair.js';
import { BOTTOMS, SHOES, TOPS } from './parts/outfits.js';

export const SKINS = ['caramel', 'pearl', 'espresso', 'golden', 'rose', 'cocoa', 'almond', 'peach', 'cinnamon', 'honey'];
/** Accessory ids by slot; none drawn yet (the layers exist in Avatar.jsx). */
export const ACCESSORIES = {};

export const defaultRecipe = Object.freeze({
  v: 1,
  skin: 'caramel',
  eyes: 'round-brown',
  hair: 'wavy',
  hairColor: 'chocolate',
  top: 'popstar',
  bottom: 'tutu',
  shoes: 'boots',
  acc: Object.freeze([]),
  pet: null,
});

const pick = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);

export function splitEyes(eyes) {
  const [style, color] = typeof eyes === 'string' ? eyes.split('-') : [];
  const [dStyle, dColor] = defaultRecipe.eyes.split('-');
  return { style: pick(style, EYE_STYLES, dStyle), color: pick(color, EYE_COLORS, dColor) };
}

export function normalizeRecipe(r) {
  const src = r && typeof r === 'object' && !Array.isArray(r) ? r : {};
  const d = defaultRecipe;
  const eyes = splitEyes(src.eyes);
  return {
    v: 1,
    skin: pick(src.skin, SKINS, d.skin),
    eyes: `${eyes.style}-${eyes.color}`,
    hair: pick(src.hair, Object.keys(HAIRS), d.hair),
    hairColor: pick(src.hairColor, HAIR_COLORS, d.hairColor),
    top: pick(src.top, Object.keys(TOPS), d.top),
    bottom: pick(src.bottom, Object.keys(BOTTOMS), d.bottom),
    shoes: pick(src.shoes, Object.keys(SHOES), d.shoes),
    acc: Array.isArray(src.acc) ? src.acc.filter((id) => typeof id === 'string' && id in ACCESSORIES) : [],
    pet: typeof src.pet === 'string' && src.pet ? src.pet : null,
  };
}

export const serialize = (r) => JSON.stringify(normalizeRecipe(r));

export function parse(json) {
  try {
    return normalizeRecipe(JSON.parse(json));
  } catch {
    return normalizeRecipe(null);
  }
}
