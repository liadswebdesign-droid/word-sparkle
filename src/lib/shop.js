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
 * The surprise gift for a finished story: always something she does not own yet. Furniture only (outfits and faces are
 * the basic creator's and stay free), themed to the quest's zone first, otherwise the next piece in the catalogue.
 * null when she owns every piece.
 */
export function pickGift(storage, zone) {
  const left = unownedItems(storage).filter((it) => it.kind === 'furniture');
  return left.find((it) => it.zone === zone) ?? left[0] ?? null;
}
