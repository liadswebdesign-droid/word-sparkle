// What can be owned beyond the basics, and who owns it (PLAN T4.2, BP-E). Data: lib/shop-data.json.
// Ownership is a list of item ids under the girl's profile key 'shop-owned' (ids only, PLAN constraint 10). Nothing
// here ever expires or is taken away; a basic (any avatar part, any of the 12 starter pieces, the bedroom) is never
// in this list because it is always hers.
import data from './shop-data.json';

const KEY = 'shop-owned';
export const SHOP_ITEMS = Object.freeze(data.items.map((it) => Object.freeze({ ...it })));
const BY_ID = new Map(SHOP_ITEMS.map((it) => [it.id, it]));
export const shopItem = (id) => BY_ID.get(id) ?? null;
export const priceOf = (id) => shopItem(id)?.price ?? 0;

export const ownedIds = (storage) => {
  const v = storage.get(KEY, []);
  return Array.isArray(v) ? v.filter((id) => BY_ID.has(id)) : [];
};
export const isOwned = (storage, id) => ownedIds(storage).includes(id);
/** Adds an item to what she owns (idempotent, known ids only). Returns true when it was new. */
export function grant(storage, id) {
  if (!BY_ID.has(id) || isOwned(storage, id)) return false;
  storage.set(KEY, [...ownedIds(storage), id]);
  return true;
}
export const unownedItems = (storage) => SHOP_ITEMS.filter((it) => !isOwned(storage, it.id));
export const ownedItems = (storage) => ownedIds(storage).map(shopItem);

/**
 * Wearables (kind 'wear', the closet's hats, glasses, vests, shirts, pants, shoes, necklaces and bracelets). Every slot
 * has 12 pieces: the first 9 are basics, free from the start like every other avatar part; the last 3 are special pieces
 * that she earns as a story gift or buys with sparkles (two-tap confirm, like the furniture shop). Each special piece
 * is one entry in shop-data.json: id "wear-<slot>-<piece>", slot, piece (= the recipe id and manifest id), label,
 * zone, price 3-5. The closet shows a special piece she does not own with a price badge; wearing it needs it owned.
 * The recipe itself never checks ownership (a sister's avatar or an old save always draws).
 */
export const wearShopId = (slot, piece) => `wear-${slot}-${piece}`;
/** The shop entry of a special piece, or null for a basic. */
export const wearItem = (slot, piece) => {
  const it = BY_ID.get(wearShopId(slot, piece));
  return it && it.kind === 'wear' ? it : null;
};
/** Can she wear this piece now? Basics always; a special piece once she owns it. */
export const canWear = (storage, slot, piece) => !wearItem(slot, piece) || isOwned(storage, wearShopId(slot, piece));
/** What a gift card or the shop card draws for a wearable: the piece alone (avatar/item/, art/pipeline/accessories.py). */
export function wearArt(id) {
  const it = BY_ID.get(id);
  if (!it || it.kind !== 'wear') return null;
  return { label: it.label, src: `avatar/item/${it.slot}-${it.piece}.webp`, filter: null, room: false, wear: true };
}

/**
 * The surprise gift for a finished story: always something she does not own yet. Furniture or a special wearable
 * (rooms are bought; skins, hair, outfits and faces are the basic creator's and stay free). Themed to the quest's zone
 * first; when the zone has both kinds left, the kind she owns fewer of from the shop (furniture on a tie), so gifts
 * take turns between her room and her closet. Otherwise the next piece in the catalogue. null when she owns every piece.
 */
export function pickGift(storage, zone) {
  const left = unownedItems(storage).filter((it) => it.kind === 'furniture' || it.kind === 'wear');
  const inZone = left.filter((it) => it.zone === zone);
  const pool = inZone.length ? inZone : left;
  if (!pool.length) return null;
  const owned = ownedItems(storage);
  const have = (kind) => owned.filter((it) => it.kind === kind).length;
  const kind = have('wear') < have('furniture') ? 'wear' : 'furniture';
  return pool.find((it) => it.kind === kind) ?? pool[0];
}
