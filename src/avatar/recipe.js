// The avatar recipe (PLAN.md T2.2): {v:1, skin, eyes, hair, hairColor, top, bottom, shoes, acc:[], pet}.
// `eyes` holds the eye style and colour together as "<style>-<colour>", e.g. "round-brown", so the schema keeps its
// one field. Anything missing or unknown falls back to the default, so an old or damaged recipe never crashes.
import { EYE_COLORS, EYE_STYLES } from './parts/eyes.js';
import { HAIR_COLORS, HAIRS } from './parts/hair.js';
import { BOTTOMS, SHOES, TOPS } from './parts/outfits.js';
import manifest from './manifest.json';
import { BLINKS } from './expr.js';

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

// ---- Route C (image layers, PLAN.md T1.4): {v:2, skin, hair, hairColor, outfit, face, hat, glasses, vest, top, pants,
// shoes, necklace, bracelets, pet}.
// The part ids come from manifest.json, written by art/pipeline/build_avatar.py. `face` is the resting expression.
const idsOf = (kind) => [...new Set(manifest.parts.filter((p) => p.kind === kind).map((p) => p.id))];
const coloursOf = (kind) => [...new Set(manifest.parts.filter((p) => p.kind === kind).map((p) => p.colour))];

/** The separate wearable pieces (art/pipeline/accessories.py): recipe field = manifest kind = closet tab. Each is
 *  optional (null = none). 12 per slot; the last 3 of each slot are special pieces (lib/shop.js). `top` is a shirt, worn
 *  instead of the outfit and always with pants. */
export const WEAR_SLOTS = Object.freeze(['hat', 'glasses', 'vest', 'top', 'pants', 'shoes', 'necklace', 'bracelets']);

export const PARTS_V2 = Object.freeze({
  skins: idsOf('base'),
  hairs: idsOf('hair-front'),
  hairColors: coloursOf('hair-front'),
  outfits: idsOf('outfit'),
  faces: idsOf('face'),
  ...Object.fromEntries(WEAR_SLOTS.map((s) => [s, idsOf(s)])),
});

const first = (list, preferred) => (list.includes(preferred) ? preferred : list[0]);

export const defaultRecipeV2 = Object.freeze({
  v: 2,
  skin: first(PARTS_V2.skins, 'caramel'),
  hair: first(PARTS_V2.hairs, 'wavy'),
  hairColor: first(PARTS_V2.hairColors, 'chocolate'),
  outfit: first(PARTS_V2.outfits, 'popstar'),
  face: first(PARTS_V2.faces, 'happy'),
  ...Object.fromEntries(WEAR_SLOTS.map((s) => [s, null])),
  pet: null,
});

/** A worn piece: a known id of that slot, else null (none). */
const piece = (value, slot) => (typeof value === 'string' && PARTS_V2[slot].includes(value) ? value : null);

/** The pants that come with a shirt when she has chosen none, so a saved shirt always draws a dressed girl. */
export const TOP_PANTS = first(PARTS_V2.pants, 'jeans');

/** Any object (a v1 recipe included) -> a valid v2 recipe; unknown or missing ids fall back to the default, an unknown
 *  piece to none. Migration: before the hat slot the witch hat came with the witch outfit, so a recipe with no `hat`
 *  key at all and the witch outfit keeps its hat (an explicit null stays none; with a shirt on, the outfit is
 *  out of sight, and its hat with it: a live copy leaves empty slots out). A v1 `top` names a drawn top of that
 *  time, not a shirt. `outfit` stays in the recipe under a shirt (it comes back when the shirt goes). */
export function normalizeRecipeV2(r) {
  const src = r && typeof r === 'object' && !Array.isArray(r) ? r : {};
  const d = defaultRecipeV2;
  const outfit = pick(src.outfit, PARTS_V2.outfits, d.outfit);
  const top = src.v === 1 ? null : piece(src.top, 'top');
  const hat = !('hat' in src) && outfit === 'witch' && !top ? 'witch' : src.hat;
  const worn = { ...src, hat, top, pants: piece(src.pants, 'pants') ?? (top && TOP_PANTS) };
  return {
    v: 2,
    skin: pick(src.skin, PARTS_V2.skins, d.skin),
    hair: pick(src.hair, PARTS_V2.hairs, d.hair),
    hairColor: pick(src.hairColor, PARTS_V2.hairColors, d.hairColor),
    outfit,
    face: pick(src.face, PARTS_V2.faces, d.face),
    ...Object.fromEntries(WEAR_SLOTS.map((s) => [s, piece(worn[s], s)])),
    pet: typeof src.pet === 'string' && src.pet ? src.pet : null,
  };
}

const byKey = new Map(manifest.parts.map((p) => [`${p.kind}|${p.id}|${p.colour ?? ''}`, p]));
// Draw order (manifest.order, back to front): hair-back, base, outfit-skin, pants, pants-seat, outfit, top, outfit-legs, outfit-feet,
// shoes, vest, necklace, bracelets, face, blink (closed eyelids, only when asked), glasses, hair-front, hat. Pants lie under the outfit (a dress or a hoodie
// covers their top, like leggings); an outfit's full-length legwear (`outfit-legs`: pyjama trousers, witch tights) is
// left out when she wears pants, and its own shoes (`outfit-feet`) when she wears shoes, so a big slipper never sticks
// out around a ballet flat; vest, necklace and bracelets go over the outfit; glasses sit on the
// face under the fringe; a hat goes over the hair. A shirt (`top`) is worn instead of the outfit: none of the outfit's
// layers is drawn. `pants-seat` is the top of some leggings, which only a shirt leaves in sight (art/pipeline/tops.py).
const LAYER_KEYS = {
  'hair-back': (r) => [r.hair, r.hairColor],
  base: (r) => [r.skin, ''],
  'outfit-skin': (r) => [r.top ? null : r.outfit, r.skin],
  'pants-seat': (r) => [r.top ? r.pants : null, ''],
  outfit: (r) => [r.top ? null : r.outfit, ''],
  'outfit-legs': (r) => [r.pants || r.top ? null : r.outfit, ''],
  'outfit-feet': (r) => [r.shoes || r.top ? null : r.outfit, ''],
  face: (r, expr) => [expr, r.skin],
  blink: (r, expr, blink) => [blink && BLINKS.includes(expr) ? 'blink' : null, r.skin],
  'hair-front': (r) => [r.hair, r.hairColor],
  ...Object.fromEntries(WEAR_SLOTS.map((s) => [s, (r) => [r[s], '']])),
};

/** The layers her legs are drawn in. `base` is her whole body, so it is in both parts and each shows its own piece. */
const LEG_KINDS = ['base', 'pants', 'pants-seat', 'outfit-legs', 'outfit-feet', 'shoes'];
/** Where the two parts meet, in canvas px: below `top` and between `left` and `right` the base is legs (her hands hang
 *  beside them); `mid` is the gap between the legs in every leg layer. */
export const LEGS = Object.freeze({ top: 500, left: 164, right: 347, mid: 252 });

/** The image layers for a recipe, back to front: [{kind, file}] (file relative to the public root). `blink`: add the
 *  closed-eyelid layer (kind 'blink', right over the face) when this expression's eyes are open (expr.js BLINKS); the
 *  renderer shows it only for a moment now and then. `part`: 'legs' = only the layers with legs in them, 'body' = all
 *  of her without her legs (she sits: her legs are drawn on their own, turned; room/Stage.jsx). */
export function avatarLayers(recipe, expr, { blink = false, part } = {}) {
  const r = normalizeRecipeV2(recipe);
  const face = PARTS_V2.faces.includes(expr) ? expr : r.face;
  const inPart = (kind) => !part || LEG_KINDS.includes(kind) === (part === 'legs') || kind === 'base';
  return manifest.order.filter(inPart).flatMap((kind) => {
    const [id, colour] = LAYER_KEYS[kind](r, face, blink);
    const p = byKey.get(`${kind}|${id}|${colour}`);
    if (!p) return [];
    // A tall layer (a hat) rises above the canvas: `top` < 0 and `height` > canvas, in canvas px.
    return [p.top ? { kind, file: p.file, top: p.top, height: p.height } : { kind, file: p.file }];
  });
}

export const AVATAR_CANVAS = manifest.canvas;
