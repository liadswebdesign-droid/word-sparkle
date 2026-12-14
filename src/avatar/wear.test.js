// The separate wearable pieces (hats, glasses, vests, pants, shoes, necklaces, bracelets): recipe migration, draw
// order, which pieces are locked, buying and gifts that are wearables.
import { describe, expect, it } from 'vitest';
import manifest from './manifest.json';
import { PARTS_V2, WEAR_SLOTS, avatarLayers, defaultRecipeV2, normalizeRecipeV2, parse, serialize } from './recipe.js';
import { CATEGORIES, itemsOf, lockOf, tapItem, wear } from '../components/closet/catalog.js';
import { SHOP_ITEMS, canWear, grant, isOwned, pickGift, wearArt, wearItem, wearShopId } from '../lib/shop.js';
import { buy, onQuestDone } from '../lib/rewards.js';
import { EXPRESSIONS, exprFor } from './expr.js';

const memStorage = () => {
  const m = new Map();
  return { get: (k, fallback = null) => (m.has(k) ? JSON.parse(m.get(k)) : fallback), set: (k, v) => m.set(k, JSON.stringify(v)), m };
};
const cat = (id) => CATEGORIES.find((c) => c.id === id);
const kinds = (r, expr = 'happy') => avatarLayers(r, expr).map((l) => l.kind);

describe('wearable slots in the manifest', () => {
  it('has 12 pieces in every slot, the witch hat first', () => {
    for (const s of WEAR_SLOTS) expect(PARTS_V2[s], s).toHaveLength(12);
    expect(PARTS_V2.hat[0]).toBe('witch');
  });

  it('every piece has its gift picture', async () => {
    const { existsSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const pub = fileURLToPath(new URL('../../public/', import.meta.url));
    for (const s of WEAR_SLOTS) for (const id of PARTS_V2[s]) expect(existsSync(`${pub}avatar/item/${s}-${id}.webp`), `${s}-${id}`).toBe(true);
  });

  it('no hat rises higher than the witch hat', () => {
    const hats = manifest.parts.filter((p) => p.kind === 'hat');
    const witch = hats.find((p) => p.id === 'witch');
    for (const h of hats) expect(h.top ?? 0, h.id).toBeGreaterThanOrEqual(witch.top);
  });
});

describe('recipe migration', () => {
  it('an old recipe (no piece keys) keeps working and wears nothing extra', () => {
    const old = { v: 2, skin: 'cocoa', hair: 'buns', hairColor: 'mint', outfit: 'hoodie', face: 'oops', pet: null };
    const r = normalizeRecipeV2(old);
    expect(r).toEqual({ ...old, hat: null, glasses: null, vest: null, pants: null, shoes: null, necklace: null, bracelets: null });
    expect(kinds(old)).toEqual(['hair-back', 'base', 'outfit-skin', 'outfit', 'outfit-feet', 'face', 'hair-front'].filter((k) => kinds(old).includes(k)));
  });

  it('an old witch recipe keeps its hat (the hat used to come with the outfit); an explicit none stays none', () => {
    const old = { v: 2, skin: 'pearl', hair: 'wavy', hairColor: 'ginger', outfit: 'witch', face: 'happy' };
    expect(normalizeRecipeV2(old).hat).toBe('witch');
    expect(kinds(old)).toContain('hat');
    expect(normalizeRecipeV2({ ...old, hat: null }).hat).toBeNull();
    expect(kinds({ ...old, hat: null })).not.toContain('hat');
    // and the witch hat now goes with any outfit
    expect(kinds({ ...old, outfit: 'hoodie', hat: 'witch' })).toContain('hat');
  });

  it('unknown pieces fall back to none, field by field, and a full look round-trips', () => {
    const look = { ...defaultRecipeV2 };
    for (const s of WEAR_SLOTS) look[s] = PARTS_V2[s][3];
    expect(parse(serialize(look))).toEqual(look);
    const bad = normalizeRecipeV2({ ...look, hat: 'top-hat', glasses: 7, shoes: '' });
    expect(bad).toEqual({ ...look, hat: null, glasses: null, shoes: null });
  });
});

describe('draw order', () => {
  const all = (() => {
    const r = { v: 2, skin: 'espresso', hair: 'wavy', hairColor: 'sky', outfit: 'pyjamas', face: 'happy' };
    for (const s of WEAR_SLOTS) r[s] = PARTS_V2[s][1];
    return r;
  })();

  it('pants under the outfit; shoes, vest, necklace, bracelets over it; glasses under the fringe; hat on top', () => {
    const k = kinds(all);
    const at = (x) => k.indexOf(x);
    expect(k).toEqual(manifest.order.filter((x) => k.includes(x)));
    expect(at('pants')).toBeLessThan(at('outfit'));
    for (const over of ['shoes', 'vest', 'necklace', 'bracelets']) expect(at(over), over).toBeGreaterThan(at('outfit'));
    expect(at('necklace')).toBeGreaterThan(at('vest'));
    expect(at('glasses')).toBeGreaterThan(at('face'));
    expect(at('glasses')).toBeLessThan(at('hair-front'));
    expect(k[k.length - 1]).toBe('hat');
  });

  it('wearing shoes leaves the outfit\'s own shoes out; taking them off brings them back', () => {
    expect(kinds(all)).not.toContain('outfit-feet');
    expect(kinds({ ...all, shoes: null })).toContain('outfit-feet');
  });

  it('wearing pants leaves full-length outfit legwear out (pyjama trousers), so the pants show', () => {
    expect(kinds(all)).not.toContain('outfit-legs');
    expect(kinds({ ...all, pants: null })).toContain('outfit-legs');
  });
});

describe('expressions and blink', () => {
  it('every expression is in the manifest for every skin', () => {
    for (const e of EXPRESSIONS) {
      for (const s of PARTS_V2.skins) {
        expect(manifest.parts.some((p) => p.kind === 'face' && p.id === e && p.colour === s), `${e} ${s}`).toBe(true);
      }
    }
  });

  it('exprFor maps the room moments, anything else is happy', () => {
    expect(['walk-start', 'walk', 'arrive', 'spell', 'oops', 'yay'].map(exprFor)).toEqual(['wow', 'happy', 'wink', 'proud', 'oops', 'giggle']);
    expect(exprFor('nope')).toBe('happy');
  });

  it('blink adds the closed-lid layer right over an open-eyed face, in her skin; never on closed-eyed faces', () => {
    const r = { v: 2, skin: 'cocoa', hair: 'bob', hairColor: 'mint', outfit: 'hoodie', face: 'happy' };
    const lay = avatarLayers(r, 'happy', { blink: true });
    const i = lay.findIndex((l) => l.kind === 'blink');
    expect(lay[i - 1].kind).toBe('face');
    expect(lay[i].file).toBe('avatar/blink-cocoa.webp');
    expect(avatarLayers(r, 'happy').some((l) => l.kind === 'blink')).toBe(false);
    for (const e of ['giggle', 'wink', 'proud', 'wow']) expect(avatarLayers(r, e, { blink: true }).some((l) => l.kind === 'blink'), e).toBe(false);
  });
});

describe('closet: wearable tabs', () => {
  it('has one tab per slot, a none tile first, and every piece shown', () => {
    for (const s of WEAR_SLOTS) {
      const c = cat(s);
      expect(c.field).toBe(s);
      expect(c.say).toBeTruthy();
      expect(itemsOf(c)).toEqual([null, ...PARTS_V2[s]]);
    }
  });

  it('tap wears, tap again takes off, the none tile takes off', () => {
    const c = cat('glasses');
    const on = tapItem(defaultRecipeV2, c, 'heart');
    expect(on.glasses).toBe('heart');
    expect(tapItem(on, c, 'heart').glasses).toBeNull();
    expect(tapItem(on, c, null).glasses).toBeNull();
    expect(wear(on, cat('hat'), 'beret')).toEqual({ ...on, hat: 'beret' });
    // a basic tab is not a toggle: tapping the worn outfit keeps it
    expect(tapItem(on, cat('outfit'), on.outfit).outfit).toBe(on.outfit);
  });

  it('9 basics per slot are never locked; the last 3 are special until she owns them', () => {
    const storage = memStorage();
    for (const s of WEAR_SLOTS) {
      const c = cat(s);
      const pieces = PARTS_V2[s];
      const locked = pieces.filter((p) => lockOf(storage, c, p));
      expect(locked, s).toEqual(pieces.slice(-3));
      expect(lockOf(storage, c, null)).toBeNull();
      for (const p of pieces.slice(0, 9)) expect(canWear(storage, s, p)).toBe(true);
      for (const p of locked) {
        const it = lockOf(storage, c, p);
        expect(it.kind).toBe('wear');
        expect(it.price).toBeGreaterThanOrEqual(3);
        expect(it.price).toBeLessThanOrEqual(5);
      }
    }
    // the basic creator is never locked
    for (const c of CATEGORIES.filter((x) => !x.wear)) for (const id of itemsOf(c)) expect(lockOf(storage, c, id)).toBeNull();
  });

  it('buying a special piece unlocks it for her only, once, never below 0', () => {
    const me = memStorage();
    const sister = memStorage();
    const it = wearItem('hat', PARTS_V2.hat[11]);
    expect(buy(me, it.id)).toEqual({ ok: false, reason: 'short' });
    me.set('sparkles', it.price);
    expect(buy(me, it.id)).toEqual({ ok: true });
    expect(me.get('sparkles')).toBe(0);
    expect(lockOf(me, cat('hat'), it.piece)).toBeNull();
    expect(lockOf(sister, cat('hat'), it.piece)).not.toBeNull();
    expect(buy(me, it.id)).toEqual({ ok: false, reason: 'owned' });
  });
});

describe('shop data and gifts', () => {
  const wearItems = SHOP_ITEMS.filter((i) => i.kind === 'wear');

  it('lists exactly the 3 special pieces of each slot, with ids that match the manifest', () => {
    expect(wearItems).toHaveLength(3 * WEAR_SLOTS.length);
    for (const it of wearItems) {
      expect(it.id).toBe(wearShopId(it.slot, it.piece));
      expect(PARTS_V2[it.slot].slice(-3)).toContain(it.piece);
      expect(wearArt(it.id).src).toBe(`avatar/item/${it.slot}-${it.piece}.webp`);
      expect(it.label).toBeTruthy();
      expect(Number.isInteger(it.zone)).toBe(true);
    }
  });

  it('a story gift can be a wearable; gifts take turns between room and closet; a wearable gift is hers to wear', () => {
    const storage = memStorage();
    const quest = (id, zone) => ({ id, zone, game: 'quest', reward: 3, steps: [] });
    const g1 = onQuestDone(storage, quest('q1', 1)).gift;
    const g2 = onQuestDone(storage, quest('q2', 1)).gift;
    expect(g1.kind).toBe('furniture');
    expect(g2.kind).toBe('wear');
    const it = SHOP_ITEMS.find((i) => i.id === g2.id);
    expect(isOwned(storage, it.id)).toBe(true);
    expect(canWear(storage, it.slot, it.piece)).toBe(true);
    expect(lockOf(storage, cat(it.slot), it.piece)).toBeNull();
  });

  it('pickGift gives a wearable when only wearables are left, and null when she owns everything', () => {
    const storage = memStorage();
    for (const it of SHOP_ITEMS) if (it.kind === 'furniture') grant(storage, it.id);
    expect(pickGift(storage, 3).kind).toBe('wear');
    for (const it of wearItems) grant(storage, it.id);
    expect(pickGift(storage, 3)).toBeNull();
  });
});
