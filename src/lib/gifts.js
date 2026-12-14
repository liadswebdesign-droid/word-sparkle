// Gifts between the twins (PLAN T5.2, LiaD 2026-12-14): she buys a shop piece for her sister with her own sparkles; it
// arrives wrapped in her sister's room and is hers once unwrapped. She never gives away anything she owns, and
// nothing she owns is ever taken (BP-E). The pure part lives here; lib/family.js does the sending and receiving.
//
//   giftable(sisterOwned, sent)   shop pieces her sister does not own and that she has not already sent her
//   noteSent(storage, toKid, id) / sentTo(storage, toKid)   what she sent, per sister (so a piece is never sent twice)
//   openGift(storage, gift)       unwrap {id, itemId}: grants the piece through lib/shop.js, once per gift id.
//                                 -> { kind, id } (what she got) | { already: true } (this gift was opened before)
//
// Idempotent on both sides:
//   - the sender is charged once, after the server took the gift (lib/family.js), and a piece in `sent` is not offered again;
//   - the receiver remembers every opened gift id ('gifts-opened'), so a gift that shows up again (her line dropped
//     before the server deleted it, or a second tablet) is cleared without granting twice.
// If she somehow owns the piece already when she unwraps (she bought it herself between the send and the unwrap), she
// gets another piece of the same kind at the same price or less instead, so her sister's sparkles are never wasted.
import { SHOP_ITEMS, grant, isOwned, shopItem } from './shop.js';

const SENT = 'gifts-sent';
const OPENED = 'gifts-opened';
const OPENED_KEEP = 300; // push ids are unique, so a long tail is enough; old ones can never come back after 60 days

export const giftable = (sisterOwned = [], sent = []) => {
  const no = new Set([...sisterOwned, ...sent]);
  return SHOP_ITEMS.filter((it) => !no.has(it.id));
};

const sentMap = (storage) => {
  const v = storage.get(SENT, {});
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
};
export const sentTo = (storage, toKid) => (Array.isArray(sentMap(storage)[toKid]) ? sentMap(storage)[toKid] : []);
export function noteSent(storage, toKid, itemId) {
  const m = sentMap(storage);
  if (sentTo(storage, toKid).includes(itemId)) return;
  storage.set(SENT, { ...m, [toKid]: [...sentTo(storage, toKid), itemId] });
}

const opened = (storage) => {
  const v = storage.get(OPENED, []);
  return Array.isArray(v) ? v : [];
};
export const wasOpened = (storage, giftId) => opened(storage).includes(giftId);

/** The piece she gets for `itemId`: itself, or (owned already) another of its kind at that price or less. */
export function pieceFor(storage, itemId) {
  const it = shopItem(itemId);
  if (!it) return null;
  if (!isOwned(storage, it.id)) return it;
  const left = SHOP_ITEMS.filter((x) => !isOwned(storage, x.id));
  return left.find((x) => x.kind === it.kind && x.price <= it.price) ?? left.find((x) => x.price <= it.price) ?? null;
}

export function openGift(storage, gift) {
  if (!gift?.id || wasOpened(storage, gift.id)) return { already: true };
  const piece = pieceFor(storage, gift.itemId);
  if (piece) grant(storage, piece.id);
  storage.set(OPENED, [...opened(storage), gift.id].slice(-OPENED_KEEP));
  // she owns every piece already: the box still shows her sister's piece (she keeps it, nothing is lost)
  const shown = piece ?? shopItem(gift.itemId);
  return shown ? { kind: shown.kind, id: shown.id } : { already: true };
}
