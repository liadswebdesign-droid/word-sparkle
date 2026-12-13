// The avatar recipe (PLAN.md T2.2): {v:1, skin, eyes, hair, hairColor, top, bottom, shoes, acc:[], pet}.
// `eyes` holds the eye style and colour together as "<style>-<colour>", e.g. "round-brown", so the schema keeps its
// one field. Anything missing or unknown falls back to the default, so an old or damaged recipe never crashes.
import { EYE_COLORS, EYE_STYLES } from './parts/eyes.js';
import { HAIR_COLORS, HAIRS } from './parts/hair.js';
import { BOTTOMS, SHOES, TOPS } from './parts/outfits.js';
import manifest from './manifest.json';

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
  if (src.v === 2) return normalizeRecipeV2(src);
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

// ---- Route C (image layers, PLAN.md T1.4): {v:2, skin, hair, hairColor, outfit, face, pet}.
// The part ids come from manifest.json, written by art/pipeline/build_avatar.py. `face` is the resting expression.
const idsOf = (kind) => [...new Set(manifest.parts.filter((p) => p.kind === kind).map((p) => p.id))];
const coloursOf = (kind) => [...new Set(manifest.parts.filter((p) => p.kind === kind).map((p) => p.colour))];

export const PARTS_V2 = Object.freeze({
  skins: idsOf('base'),
  hairs: idsOf('hair-front'),
  hairColors: coloursOf('hair-front'),
  outfits: idsOf('outfit'),
  faces: idsOf('face'),
});

const first = (list, preferred) => (list.includes(preferred) ? preferred : list[0]);

export const defaultRecipeV2 = Object.freeze({
  v: 2,
  skin: first(PARTS_V2.skins, 'caramel'),
  hair: first(PARTS_V2.hairs, 'wavy'),
  hairColor: first(PARTS_V2.hairColors, 'chocolate'),
  outfit: first(PARTS_V2.outfits, 'popstar'),
  face: first(PARTS_V2.faces, 'happy'),
  pet: null,
});

/** Any object (a v1 recipe included) -> a valid v2 recipe; unknown or missing ids fall back to the default. */
export function normalizeRecipeV2(r) {
  const src = r && typeof r === 'object' && !Array.isArray(r) ? r : {};
  const d = defaultRecipeV2;
  return {
    v: 2,
    skin: pick(src.skin, PARTS_V2.skins, d.skin),
    hair: pick(src.hair, PARTS_V2.hairs, d.hair),
    hairColor: pick(src.hairColor, PARTS_V2.hairColors, d.hairColor),
    outfit: pick(src.outfit, PARTS_V2.outfits, d.outfit),
    face: pick(src.face, PARTS_V2.faces, d.face),
    pet: typeof src.pet === 'string' && src.pet ? src.pet : null,
  };
}

const byKey = new Map(manifest.parts.map((p) => [`${p.kind}|${p.id}|${p.colour ?? ''}`, p]));
const LAYER_KEYS = {
  'hair-back': (r) => [r.hair, r.hairColor],
  base: (r) => [r.skin, ''],
  'outfit-skin': (r) => [r.outfit, r.skin],
  outfit: (r) => [r.outfit, ''],
  face: (r, expr) => [expr, r.skin],
  'hair-front': (r) => [r.hair, r.hairColor],
  hat: (r) => [r.outfit, ''],
};

/** The image layers for a recipe, back to front: [{kind, file}] (file relative to the public root). */
export function avatarLayers(recipe, expr) {
  const r = normalizeRecipeV2(recipe);
  const face = PARTS_V2.faces.includes(expr) ? expr : r.face;
  return manifest.order.flatMap((kind) => {
    const [id, colour] = LAYER_KEYS[kind](r, face);
    const p = byKey.get(`${kind}|${id}|${colour}`);
    if (!p) return [];
    // A tall layer (the witch hat) rises above the canvas: `top` < 0 and `height` > canvas, in canvas px.
    return [p.top ? { kind, file: p.file, top: p.top, height: p.height } : { kind, file: p.file }];
  });
}

export const AVATAR_CANVAS = manifest.canvas;
