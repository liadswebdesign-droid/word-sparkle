// Her home room (PLAN T2.3): the layout schema, the furniture catalogue, snapping and saving.
//
//   room = { v: 2, bg: 'bedroom', items: [{ uid, id, x, y, z, flip }], seat }   (a plain JSON value, nothing else)
//   seat = the uid of the piece her avatar sits or lies on (T4.10), or null when she stands
//
// Units. y: the room is 625 tall (ROOM_H). x: since v 2 the room is three screens wide, WIDE_W = 3000 units, and she
// pans along it (components/room/camera.js). One "screen" of room is ROOM_W = 1000 units (the 16:10 box that covers
// the screen), so 1 unit is the same size it always was. The middle third, x MID_X .. MID_X + ROOM_W (1000 .. 2000),
// is the room she had before (the wide art's middle third is that art, pixel for pixel).
// (x, y) is the item's contact point: horizontal centre, bottom edge. The wall meets the floor at SEAM (art/STYLE.md
// 6.1: bottom 30 % of the frame is floor; the real bedroom art's seam is at 430). `z` is derived (see zOf), stored
// only so a synced copy (T5.1 /families/{fid}/homes/{uid}) draws the same order.
// Saved per girl under the profile key `room`.
//
// Versions (normalizeRoom brings any of them up to date; loadRoom writes the upgrade back once):
//   v 1  (to 2026-12-13)  one screen wide: x 0 .. 1000.   -> v 2: x + MID_X, so every piece keeps its spot.
//   v 2  (2026-12-14)     three screens wide: x 0 .. 3000.
// A layout with no `v`, or a v this code does not know (a newer app on the other tablet), falls back to the
// starter room rather than guessing at its units.
// `seat` (2026-12-14) is an optional field of v 2, not a v 3: it changes no unit, a layout without it simply has her
// standing, and an app from before it drops the field when it normalizes (she stands, the room is untouched). A v 3
// would make that older app throw the whole room away for the starter room (the rule above). A seat that names no
// sittable piece of the layout reads as null.
import { profileStore } from './store.js';
import { SHOP_ITEMS, ownedIds } from './shop.js';

export const LAYOUT_V = 2;
export const ROOM_W = 1000; // one screen of room
export const WIDE_W = 3 * ROOM_W; // the whole room
export const MID_X = ROOM_W; // where the middle third (the old room) starts
export const ROOM_H = 625;
export const SEAM = 430; // y where the back wall meets the floor
export const MAX_ITEMS = 60; // a 3-screen-wide room (T4.6); live rules allow up to 100
// Every piece stays inside this band (a little in from the two end walls); she can pan to any of it.
export const ROOM_X = [40, WIDE_W - 40];
export const FLOOR_Y = [SEAM + 20, 610]; // where a floor item's base may stand
export const WALL_TOP = 60; // wall items stay below this
export const WALL_BOTTOM = SEAM - 20;

/**
 * Where she can sit or lie (T4.10), per base piece. Numbers are fractions of the piece's drawn box (0..1 from its
 * left / top edge, as drawn unflipped), so a flipped piece mirrors them and a recolour (same art) inherits them.
 *   pose   'sit' in a chair or cushion, 'lie' in bed, 'floor' sitting on a rug
 *   x, y   where her hips go (sit, floor), or her neck (lie): on the quilt's top edge, below a pillow
 *   scale  her size there (1 = her standing size)
 *   legs   sit and floor: how each leg is placed, in px of her 768 px tall picture (Stage.jsx Figure). up: pushed this
 *          far up under her skirt (her thighs point at us, so they look short); turn: degrees turned out from the hip
 *   front  the piece's part that draws over her, the bed's quilt (art/pipeline/seat_fronts.py cuts it from the piece's
 *          own picture). She sits in front of everything else.
 * In bed she lies the way the bed faces: her head on the left pillow (the right one when it is flipped), the rest of her
 * under the quilt. The desk's art has a little chair in front of it. She draws in front of all of it, on its seat, so it
 * reads as a chair that faces us. The vanity has no stool, so it gets no seat. The pet bed stays the pet's.
 */
const SEATS = {
  bed: { pose: 'lie', x: 0.31, y: 0.475, scale: 0.68, front: true },
  'egg-chair': { pose: 'sit', x: 0.45, y: 0.725, scale: 0.8, legs: { up: 60, turn: 44 } },
  beanbag: { pose: 'sit', x: 0.48, y: 0.64, scale: 0.85, legs: { up: 55, turn: 46 } },
  desk: { pose: 'sit', x: 0.40, y: 0.81, scale: 0.8, legs: { up: 80, turn: 25 } },
  rug: { pose: 'floor', x: 0.5, y: 0.6, scale: 0.9, legs: { up: 40, turn: 48 } },
};
const seatFor = (id) => {
  const s = SEATS[id];
  return s ? Object.freeze({ legs: null, ...s, front: s.front ? `art/furn-${id}-front.webp` : null }) : null;
};

/**
 * The 12 pieces. w = drawn width in room units (the avatar is 250 tall, about 167 wide, so a bed is bigger than she
 * is and a plant is smaller); ratio = image height / image width. kind: 'floor' stands on the floor strip, 'wall'
 * hangs on the back wall, 'rug' is a floor item that always lies under everything else. seat: SEATS above, or null.
 */
const piece = (id, label, w, imgW, imgH, kind = 'floor') => ({ id, label, w, h: Math.round((w * imgH) / imgW), kind, src: `art/furn-${id}.webp`, thumb: `art/thumb/${id}.webp`, seat: seatFor(id) });
export const FURNITURE = Object.freeze([
  piece('bed', 'Bed', 400, 1024, 806),
  piece('egg-chair', 'Egg chair', 245, 884, 1024),
  piece('vanity', 'Vanity', 230, 1024, 943),
  piece('wardrobe', 'Wardrobe', 300, 967, 1024),
  piece('bookshelf', 'Bookshelf', 280, 1024, 800),
  piece('rug', 'Rug', 340, 1024, 522, 'rug'),
  piece('desk', 'Desk', 300, 1024, 946),
  piece('beanbag', 'Beanbag', 200, 1024, 704),
  piece('toy-chest', 'Toy chest', 170, 1024, 648),
  piece('nightlight', 'Night light', 100, 1024, 933, 'wall'),
  piece('pet-bed', 'Pet bed', 140, 1024, 708),
  piece('plant', 'Plant', 120, 1024, 1021),
]);
// T4.2: recoloured pieces that cost sparkles or arrive as gifts (lib/shop-data.json): the same art as their base piece
// seen through a CSS filter. They are known to every layout (so a saved room always loads) but owned only when bought.
// `thumb` = the small drawer picture (art/pipeline/perf_art.py), the recolour baked in so the tile needs no filter.
export const EXTRA_FURNITURE = Object.freeze(
  SHOP_ITEMS.filter((it) => it.kind === 'furniture').map((it) => {
    const base = FURNITURE.find((f) => f.id === it.base);
    return Object.freeze({ ...base, id: it.id, label: it.label, filter: it.filter ?? null, base: base.id, thumb: `art/thumb/${it.id}.webp` });
  }),
);
const BY_ID = Object.freeze(Object.fromEntries([...FURNITURE, ...EXTRA_FURNITURE].map((f) => [f.id, f])));
export const furniture = (id) => BY_ID[id] || null;

/**
 * Which furniture she owns: the 12 starter pieces (always, free) plus every recoloured piece she bought or was given
 * (lib/shop.js). Every caller goes through here.
 */
export function ownedFurniture(profileId) {
  const mine = new Set(ownedIds(profileStore(profileId)));
  return [...FURNITURE, ...EXTRA_FURNITURE.filter((f) => mine.has(f.id))].map((f) => f.id);
}
/** Pieces she could still get (shown in the drawer with a price, never needed). */
export const shopFurniture = (profileId) => {
  const have = new Set(ownedFurniture(profileId));
  return EXTRA_FURNITURE.filter((f) => !have.has(f.id));
};

/**
 * Wall-and-floor backdrops: the bedroom is always hers, the others (shop kind 'room') are bought or given.
 *   src   the one-screen art (1800 x 1200): drawer tiles, the gift reveal, and the middle third of the room
 *   wide  the three-screen art (5400 x 1200, middle third = src pixel for pixel), or null while it is not drawn yet
 *   fill  the stand-in for the side thirds while `wide` is null: CSS stripes in the room's own wall / trim / floor
 * WIDE_ART lists the rooms whose wide file is in public/art. room.test.js fails when the list and the folder disagree,
 * so dropping a new art/room-<id>-wide.webp in only needs its id added here.
 */
export const WIDE_ART = Object.freeze(['bedroom', 'bakery', 'magic-school']);
const FILLS = {
  bedroom: { wall: '#fdc3d4', band: '#ecbadf', bandAt: 57, trim: '#985772', base: '#fce1c5', baseTo: 72.4, floor: '#fdbc7c' },
  bakery: { wall: '#fde7d3', band: '#c5e3bf', bandAt: 60.5, trim: '#b1c3a5', base: '#fceed9', baseTo: 76.7, floor: '#d9e8cc' },
  'magic-school': { wall: '#debad2', band: '#fbc3d6', bandAt: 65, trim: '#b26a98', floor: '#f3b4a6' },
};
const seamPct = +((SEAM / ROOM_H) * 100).toFixed(2);
const fillOf = (id) => {
  const f = FILLS[id] || FILLS.bedroom;
  const t = seamPct + 0.4; // the trim line sits on the seam; then an optional skirting board, then the floor
  const base = f.base ? `${f.base} ${t}% ${f.baseTo}%, ${f.trim} ${f.baseTo}% ${f.baseTo + 0.5}%, ` : '';
  const floorAt = f.base ? f.baseTo + 0.5 : t;
  return `linear-gradient(to bottom, ${f.wall} 0 ${f.bandAt}%, ${f.band} ${f.bandAt}% ${seamPct - 0.6}%, ${f.trim} ${seamPct - 0.6}% ${t}%, ${base}${f.floor} ${floorAt}%)`;
};
const roomOf = (id, label, src) => ({ id, label, src, thumb: `art/thumb/room-${id}.webp`, wide: WIDE_ART.includes(id) ? `art/room-${id}-wide.webp` : null, fill: fillOf(id) });
export const BEDROOM = roomOf('bedroom', 'Bedroom', 'art/room-bedroom.webp');
export const ROOMS = Object.freeze([BEDROOM, ...SHOP_ITEMS.filter((it) => it.kind === 'room').map((it) => roomOf(it.id, it.label, it.src))]);
export const roomBg = (id) => ROOMS.find((r) => r.id === id) || BEDROOM;
export const ownedRooms = (profileId) => {
  const mine = new Set(ownedIds(profileStore(profileId)));
  return ROOMS.filter((r) => r.id === 'bedroom' || mine.has(r.id));
};

/** What the gift reveal draws for a gift {kind, id}: { label, src, filter } or null. */
export function artOf(gift) {
  if (!gift) return null;
  if (gift.kind === 'room') {
    const r = ROOMS.find((x) => x.id === gift.id);
    return r ? { label: r.label, src: r.src, filter: null, room: true } : null;
  }
  const f = furniture(gift.id);
  return f ? { label: f.label, src: f.src, filter: f.filter ?? null, room: false } : null;
}
export const inventory = (profileId) => ownedFurniture(profileId).map(furniture).filter(Boolean);

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Draw order: rugs lie under everything, then by y (lower on screen = in front). Integer, usable as z-index. */
export const zOf = (item) => {
  const f = furniture(item.id);
  return (f?.kind === 'rug' ? 0 : 10000) + Math.round(item.y * 10);
};

/** Pulls an item onto its band (floor strip or wall) and inside the room's width; refreshes z. Never mutates. */
export function snap(item) {
  const f = furniture(item.id);
  if (!f) return item;
  const hw = f.w / 2;
  const x = clamp(Number(item.x) || 0, Math.ceil(ROOM_X[0] + hw), Math.floor(ROOM_X[1] - hw));
  const y = f.kind === 'wall' ? clamp(Number(item.y) || 0, WALL_TOP + f.h, WALL_BOTTOM) : clamp(Number(item.y) || 0, FLOOR_Y[0], FLOOR_Y[1]);
  const out = { ...item, x: Math.round(x), y: Math.round(y), flip: !!item.flip };
  out.z = zOf(out);
  return out;
}

/** Where a standing avatar (or pet) may be: on the floor strip, inside the room's width. */
export const clampFloorPoint = (x, y) => ({ x: Math.round(clamp(x, ROOM_X[0] + 60, ROOM_X[1] - 60)), y: Math.round(clamp(y, FLOOR_Y[0], FLOOR_Y[1])) });

export function nextUid(room) {
  let n = 0;
  for (const it of room.items) n = Math.max(n, parseInt(String(it.uid).replace(/\D/g, ''), 10) || 0);
  return `i${n + 1}`;
}

/** A new item of `id` near (x, y), snapped. Returns null when the room is full or the id is unknown. */
export function makeItem(room, id, x, y) {
  const f = furniture(id);
  if (!f || room.items.length >= MAX_ITEMS) return null;
  return snap({ uid: nextUid(room), id, x, y, z: 0, flip: false });
}

/** A cosy starter room in the middle third: bed, rug, plant and a night light, already placed. */
export function defaultRoom() {
  const at = (uid, id, x, y) => snap({ uid, id, x: MID_X + x, y, z: 0, flip: false });
  return {
    v: LAYOUT_V,
    bg: 'bedroom',
    items: [at('i1', 'rug', 330, 575), at('i2', 'bed', 715, 545), at('i3', 'plant', 150, 500), at('i4', 'nightlight', 500, 330)],
    seat: null,
  };
}

/** A stored layout of any known version -> the current units (no snapping, no repair). null when it is not one. */
export function migrateRoom(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.items)) return null;
  if (raw.v === LAYOUT_V) return raw;
  if (raw.v === 1) {
    // v1 x was 0..1000 in the one-screen room, which is now the middle third
    return { ...raw, v: LAYOUT_V, items: raw.items.map((it) => (it && typeof it === 'object' ? { ...it, x: (Number(it.x) || 0) + MID_X } : it)) };
  }
  return null;
}

/** Repairs whatever was stored: older versions migrated, unknown ids and non-objects dropped, extras cut, every item snapped. */
export function normalizeRoom(raw) {
  const m = migrateRoom(raw);
  if (!m) return defaultRoom();
  const seen = new Set();
  const items = [];
  for (const it of m.items) {
    if (!it || typeof it !== 'object' || !furniture(it.id) || items.length >= MAX_ITEMS) continue;
    let uid = String(it.uid ?? '');
    if (!uid || seen.has(uid)) uid = nextUid({ items });
    seen.add(uid);
    items.push(snap({ ...it, uid }));
  }
  return { v: LAYOUT_V, bg: ROOMS.some((r) => r.id === m.bg) ? m.bg : 'bedroom', items, seat: validSeat(items, m.seat) };
}

/** Her layout. A layout saved by an older version is converted once, here, and saved back in the current units. */
export function loadRoom(profileId) {
  const store = profileStore(profileId);
  const raw = store.get('room', null);
  const room = normalizeRoom(raw);
  if (raw && typeof raw === 'object' && raw.v !== LAYOUT_V && migrateRoom(raw)) store.set('room', room);
  return room;
}
export const saveRoom = (profileId, room) => profileStore(profileId).set('room', room);

/** Items in draw order (back to front). */
export const sortedItems = (room) => [...room.items].sort((a, b) => a.z - b.z);

// ---- Seats (T4.10) --------------------------------------------------------------------------------------------------

/** The seat of a piece (its base piece's, for a recolour), or null. */
export const seatOf = (id) => furniture(id)?.seat || null;

/** `uid` when it names a piece of `items` that has a seat, else null (a deleted piece, a plant, junk). */
export function validSeat(items, uid) {
  if (typeof uid !== 'string' || !uid) return null;
  const it = items.find((i) => i.uid === uid);
  return it && seatOf(it.id) ? uid : null;
}

/**
 * Where she goes on a placed piece: { uid, pose, x, y, scale, legs, front, z, frontZ, stand } in room units, or
 * null when the piece has no seat. (x, y) is her hips (sit, floor) or her neck (lie). She draws one z
 * above the piece and its front one above her; on a rug (which lies under everything) she draws as if standing where
 * she sits, so pieces nearer the front still cover her. `stand` = where she stands when she gets up: just in front.
 */
export function seatSpot(item) {
  const f = item && furniture(item.id);
  const s = f?.seat;
  if (!s) return null;
  const x = item.x - f.w / 2 + (item.flip ? 1 - s.x : s.x) * f.w;
  const y = item.y - f.h + s.y * f.h;
  const z = s.pose === 'floor' ? 10000 + Math.round(y * 10) : item.z + 1;
  return {
    uid: item.uid, pose: s.pose, x, y, scale: s.scale, legs: s.legs, front: s.front,
    z, frontZ: z + 1, stand: clampFloorPoint(x, item.y + 12),
  };
}

/**
 * Where the pet waits while its girl sits or lies on `item`: on the floor just past the piece's edge, so it covers
 * neither her feet nor the piece. side = +1 right / -1 left, the side it would rather be on; it takes the other one
 * when a wall is in the way or another seated avatar is there (avoid = their x).
 */
export function petBeside(item, side, avoid = []) {
  const reach = furniture(item.id).w / 2 + PET_GAP;
  const spots = [side, -side].map((s) => ({ x: item.x + s * reach, p: clampFloorPoint(item.x + s * reach, item.y + 12) }));
  const open = spots.filter((c) => Math.abs(c.x - c.p.x) <= 1); // not pushed back over the piece by an end wall
  const free = open.find((c) => avoid.every((x) => Math.abs(x - c.x) >= PET_CLEAR));
  return (free ?? open[0] ?? spots[0]).p;
}
const PET_GAP = 60; // from the piece's edge to the pet's middle (the pet is 100 wide)
const PET_CLEAR = 130; // the pet's middle to a seated avatar's middle: clear of her feet

/**
 * The seats other avatars hold. "Occupied" is a property of everyone in the room, not of her layout: today she is
 * alone, so this is empty; a visiting sister (T5.2, presence `seat`) adds hers. avatars = [{ id, seat }].
 */
export const takenSeats = (avatars, selfId) => new Set((avatars || []).filter((a) => a && a.id !== selfId && a.seat).map((a) => a.seat));

/** The free seat under room point (x, y): the front-most sittable piece whose box holds the point, or null. */
export function seatAt(room, x, y, taken = new Set()) {
  let best = null;
  for (const it of room.items) {
    const f = furniture(it.id);
    if (!f?.seat || taken.has(it.uid)) continue;
    if (x < it.x - f.w / 2 || x > it.x + f.w / 2 || y < it.y - f.h || y > it.y) continue;
    if (!best || it.z > best.z) best = it;
  }
  return best;
}
