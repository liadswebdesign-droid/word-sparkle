import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  EXTRA_FURNITURE, FLOOR_Y, FURNITURE, LAYOUT_V, MAX_ITEMS, MID_X, ROOMS, ROOM_W, ROOM_X, SEAM, WALL_BOTTOM, WIDE_ART, WIDE_W,
  clampFloorPoint, defaultRoom, furniture, inventory, loadRoom, makeItem, migrateRoom, normalizeRoom, petBeside, saveRoom, seatAt, seatOf,
  seatSpot, snap, sortedItems, takenSeats, validSeat, zOf,
} from './room.js';
import { profileStore } from './store.js';

describe('room', () => {
  it('has a valid cosy default room, in the middle third', () => {
    const r = defaultRoom();
    expect(r.v).toBe(LAYOUT_V);
    expect(r.bg).toBe('bedroom');
    expect(r.items.map((i) => i.id).sort()).toEqual(['bed', 'nightlight', 'plant', 'rug']);
    expect(new Set(r.items.map((i) => i.uid)).size).toBe(r.items.length);
    expect(normalizeRoom(r)).toEqual(r); // already snapped, nothing to repair
    for (const it of r.items) {
      expect(it.x).toBeGreaterThan(MID_X);
      expect(it.x).toBeLessThan(MID_X + ROOM_W);
    }
  });

  it('is three screens wide', () => {
    expect(WIDE_W).toBe(3 * ROOM_W);
    expect(MID_X).toBe(ROOM_W);
  });

  it('knows 12 pieces, all owned for now', () => {
    expect(FURNITURE).toHaveLength(12);
    expect(inventory('whoever')).toHaveLength(12);
  });

  it('round-trips a layout per profile and keeps two profiles apart', () => {
    const a = defaultRoom();
    a.items.push(snap({ uid: 'i9', id: 'desk', x: 300, y: 600, z: 0, flip: true }));
    a.items.push(snap({ uid: 'i10', id: 'plant', x: 2800, y: 500, z: 0, flip: false }));
    saveRoom('room-test-a', a);
    expect(loadRoom('room-test-a')).toEqual(a);
    expect(loadRoom('room-test-b')).toEqual(defaultRoom()); // b never saved: starter room
    const b = { ...defaultRoom(), items: [snap({ uid: 'i1', id: 'toy-chest', x: 1500, y: 500, z: 0, flip: false })] };
    saveRoom('room-test-b', b);
    expect(loadRoom('room-test-a')).toEqual(a);
    expect(loadRoom('room-test-b').items.map((i) => i.id)).toEqual(['toy-chest']);
  });

  it('migrates a one-screen (v1) layout once: every piece keeps its spot in the middle third', () => {
    const v1 = {
      v: 1, bg: 'bakery',
      items: [
        { uid: 'i1', id: 'rug', x: 330, y: 575, z: 5750, flip: false },
        { uid: 'i2', id: 'bed', x: 715, y: 545, z: 15450, flip: true },
        { uid: 'i3', id: 'plant', x: 150, y: 500, z: 15000, flip: false },
        { uid: 'i4', id: 'nightlight', x: 500, y: 330, z: 13300, flip: false },
        { uid: 'i5', id: 'egg-chair', x: 85 + 123, y: 610, z: 16100, flip: false }, // hard against the old left edge
      ],
    };
    const store = profileStore('room-test-migrate');
    store.set('room', v1);
    const r = loadRoom('room-test-migrate');
    expect(r.v).toBe(2);
    expect(r.bg).toBe('bakery');
    expect(r.items.map((i) => [i.uid, i.x, i.y, i.flip])).toEqual(v1.items.map((i) => [i.uid, i.x + MID_X, i.y, i.flip]));
    for (const i of r.items) expect(i.z).toBe(zOf(i));
    // converted once and written back: the store now holds v2, and a second load does not shift anything again
    expect(store.get('room').v).toBe(2);
    expect(store.get('room')).toEqual(r);
    expect(loadRoom('room-test-migrate')).toEqual(r);
    // a v2 layout is never touched by the migration
    expect(migrateRoom(r)).toBe(r);
  });

  it('falls back to the starter room for a layout of no known version, and does not overwrite it', () => {
    const store = profileStore('room-test-future');
    const future = { v: 3, bg: 'bedroom', items: [{ uid: 'i1', id: 'bed', x: 4000, y: 500 }] };
    store.set('room', future);
    expect(loadRoom('room-test-future')).toEqual(defaultRoom());
    expect(store.get('room')).toEqual(future); // a newer app's layout is left for the newer app
    expect(normalizeRoom({ bg: 'bedroom', items: [] })).toEqual(defaultRoom()); // no v at all
  });

  it('snap keeps floor items on the floor band and inside the room, in all three thirds', () => {
    for (const f of FURNITURE.filter((p) => p.kind !== 'wall')) {
      for (const [x, y] of [[-500, -500], [5000, 5000], [500, 100], [1500, 429], [2500, 520]]) {
        const s = snap({ uid: 'u', id: f.id, x, y, flip: false });
        expect(s.y).toBeGreaterThanOrEqual(FLOOR_Y[0]);
        expect(s.y).toBeLessThanOrEqual(FLOOR_Y[1]);
        expect(s.x - f.w / 2).toBeGreaterThanOrEqual(ROOM_X[0]);
        expect(s.x + f.w / 2).toBeLessThanOrEqual(ROOM_X[1]);
      }
    }
    // a piece in each third stays where it was put
    for (const x of [500, 1500, 2500]) expect(snap({ uid: 'u', id: 'plant', x, y: 500 }).x).toBe(x);
  });

  it('snap keeps wall items on the wall', () => {
    const nl = furniture('nightlight');
    const low = snap({ uid: 'u', id: 'nightlight', x: 500, y: 600, flip: false });
    expect(low.y).toBe(WALL_BOTTOM);
    expect(low.y).toBeLessThan(SEAM);
    const high = snap({ uid: 'u', id: 'nightlight', x: 500, y: -50, flip: false });
    expect(high.y - nl.h).toBeGreaterThanOrEqual(60);
  });

  it('orders by y, with rugs always underneath', () => {
    const r = {
      v: 2, bg: 'bedroom',
      items: [
        snap({ uid: 'a', id: 'bed', x: 500, y: 600, z: 0, flip: false }),
        snap({ uid: 'b', id: 'plant', x: 300, y: 470, z: 0, flip: false }),
        snap({ uid: 'c', id: 'rug', x: 500, y: 610, z: 0, flip: false }),
      ],
    };
    expect(sortedItems(r).map((i) => i.uid)).toEqual(['c', 'b', 'a']);
    expect(zOf(r.items[1])).toBeLessThan(zOf(r.items[0]));
  });

  it('caps the room, repairs bad data and falls back to the default room', () => {
    let r = { v: 2, bg: 'bedroom', items: [] };
    for (let i = 0; i < MAX_ITEMS + 5; i++) {
      const it = makeItem(r, 'toy-chest', 300 + i * 100, 500);
      if (it) r = { ...r, items: [...r.items, it] };
    }
    expect(r.items).toHaveLength(MAX_ITEMS);
    expect(new Set(r.items.map((i) => i.uid)).size).toBe(MAX_ITEMS);
    expect(makeItem(r, 'bed', 1, 1)).toBeNull();
    expect(normalizeRoom({ v: 2, items: [{ uid: 'x', id: 'ghost', x: 1, y: 1 }, null, { uid: 'y', id: 'bed', x: 9999, y: 9999 }] }).items).toHaveLength(1);
    expect(normalizeRoom({ v: 1, items: [{ uid: 'x', id: 'ghost', x: 1, y: 1 }, null, { uid: 'y', id: 'bed', x: 9999, y: 9999 }] }).items).toHaveLength(1);
    expect(normalizeRoom('junk')).toEqual(defaultRoom());
    const p = clampFloorPoint(-10, 0);
    expect(p.y).toBe(FLOOR_Y[0]);
    expect(p.x).toBeGreaterThanOrEqual(ROOM_X[0]);
    expect(clampFloorPoint(99999, 700).x).toBeLessThanOrEqual(ROOM_X[1]);
  });

  it('keeps the layout a plain JSON value (it syncs to /families/{fid}/homes as is)', () => {
    const r = defaultRoom();
    expect(JSON.parse(JSON.stringify(r))).toEqual(r);
    expect(Object.keys(r).sort()).toEqual(['bg', 'items', 'seat', 'v']);
    for (const it of r.items) expect(Object.keys(it).sort()).toEqual(['flip', 'id', 'uid', 'x', 'y', 'z']);
  });

  it('WIDE_ART matches the wide room files in public/art (add the id when its file lands)', () => {
    const art = fileURLToPath(new URL('../../public/art/', import.meta.url));
    const files = readdirSync(art).filter((f) => /^room-.+-wide\.webp$/.test(f)).map((f) => f.slice(5, -10)).sort();
    const known = ROOMS.map((r) => r.id);
    expect(files.filter((id) => known.includes(id)), `wide art on disk; list these ids in WIDE_ART (lib/room.js)`).toEqual([...WIDE_ART].sort());
    for (const id of WIDE_ART) {
      const p = `${art}room-${id}-wide.webp`;
      expect(existsSync(p)).toBe(true);
      // VP8/VP8L/VP8X header: check the canvas is 5400 x 1200 (three times the 1800 x 1200 room)
      expect(webpSize(readFileSync(p)), `room-${id}-wide.webp size`).toEqual([5400, 1200]);
    }
    for (const r of ROOMS) expect(r.wide).toBe(WIDE_ART.includes(r.id) ? `art/room-${r.id}-wide.webp` : null);
  });
});

describe('seats (T4.10)', () => {
  const SEAT_PIECES = ['bed', 'egg-chair', 'beanbag', 'desk', 'rug'];
  const art = fileURLToPath(new URL('../../public/', import.meta.url));
  const at = (uid, id, x, y, flip = false) => snap({ uid, id, x, y, z: 0, flip });
  const middleOf = (it) => { const f = furniture(it.id); return { x: it.x, y: it.y - f.h / 2 }; };

  it('has a seat, with its anchor inside the piece, for every sittable piece and every recolour of one', () => {
    for (const f of FURNITURE) {
      const s = seatOf(f.id);
      if (!SEAT_PIECES.includes(f.id)) { expect(s, f.id).toBeNull(); continue; }
      expect(['sit', 'lie', 'floor'], f.id).toContain(s.pose);
      for (const k of ['x', 'y']) { expect(s[k], `${f.id}.${k}`).toBeGreaterThan(0); expect(s[k], `${f.id}.${k}`).toBeLessThan(1); }
      expect(s.scale).toBeGreaterThan(0.5);
      expect(s.scale).toBeLessThanOrEqual(1);
      if (s.front) {
        // the front cut-out exists and has the piece's own canvas, so it overlays 1:1
        expect(s.front).toBe(`art/furn-${f.id}-front.webp`);
        expect(existsSync(art + s.front), s.front).toBe(true);
        expect(webpSize(readFileSync(art + s.front)), s.front).toEqual(webpSize(readFileSync(art + f.src)));
      }
    }
    expect(seatOf('bed').pose).toBe('lie');
    expect(seatOf('rug').pose).toBe('floor');
    // the quilt covers her in bed; she sits in front of everything else, on her own two legs
    for (const id of SEAT_PIECES) {
      expect(!!seatOf(id).front, id).toBe(id === 'bed');
      expect(!!seatOf(id).legs, id).toBe(id !== 'bed');
    }
    // only the cut-outs in use are shipped
    expect(readdirSync(`${art}art`).filter((n) => n.endsWith('-front.webp'))).toEqual(['furn-bed-front.webp']);
    for (const id of ['pet-bed', 'vanity', 'wardrobe', 'bookshelf', 'toy-chest', 'plant', 'nightlight']) expect(seatOf(id), id).toBeNull();
    const recolours = EXTRA_FURNITURE.filter((f) => SEAT_PIECES.includes(f.base));
    expect(recolours.length).toBeGreaterThan(0);
    for (const f of recolours) expect(seatOf(f.id), f.id).toEqual(seatOf(f.base)); // same anchor, same front file
    for (const f of EXTRA_FURNITURE.filter((x) => !SEAT_PIECES.includes(x.base))) expect(seatOf(f.id), f.id).toBeNull();
  });

  it('places her on the piece, under its front, and a flip mirrors the seat', () => {
    for (const id of SEAT_PIECES) {
      const it = at('i1', id, 1500, 560);
      const f = furniture(id);
      const sp = seatSpot(it);
      expect(sp.uid).toBe('i1');
      expect(sp.x).toBeGreaterThan(it.x - f.w / 2);
      expect(sp.x).toBeLessThan(it.x + f.w / 2);
      expect(sp.y).toBeGreaterThan(it.y - f.h);
      expect(sp.y).toBeLessThan(it.y);
      expect(sp.frontZ).toBe(sp.z + 1);
      if (f.kind !== 'rug') expect(sp.z).toBe(it.z + 1);
      expect(sp.stand.y).toBeGreaterThanOrEqual(FLOOR_Y[0]);
      const fl = seatSpot({ ...it, flip: true });
      expect(fl.x - it.x).toBeCloseTo(it.x - sp.x, 6);
      expect(fl.y).toBe(sp.y);
      expect(fl.legs).toEqual(sp.legs);
    }
    // in bed: her head over the left pillow, clear of the middle; a flipped bed puts it over the right one
    expect(seatOf('bed').x).toBeGreaterThan(0.21);
    expect(seatOf('bed').x).toBeLessThan(0.42);
    // on a rug (under everything) she draws as if standing where she sits: in front of a piece behind her, behind
    // one in front of her
    const rug = seatSpot(at('r', 'rug', 1500, 600));
    expect(rug.z).toBeGreaterThan(at('b', 'bed', 1500, rug.y - 20).z);
    expect(rug.z).toBeLessThan(at('c', 'toy-chest', 1500, rug.y + 20).z);
    expect(seatSpot(at('p', 'plant', 1500, 560))).toBeNull();
    expect(seatSpot(null)).toBeNull();
  });

  it('snaps a drop onto the seat under the finger, the front-most piece first, and nowhere else', () => {
    const room = { ...defaultRoom(), items: [at('i1', 'rug', 1500, 600), at('i2', 'egg-chair', 1500, 590), at('i3', 'plant', 2000, 500), at('i4', 'bed', 2500, 560)] };
    expect(seatAt(room, middleOf(room.items[1]).x, middleOf(room.items[1]).y)?.uid).toBe('i2'); // chair stands on the rug
    expect(seatAt(room, 1500 - 160, 590)?.uid).toBe('i1'); // the rug's edge, clear of the chair
    expect(seatAt(room, middleOf(room.items[3]).x, middleOf(room.items[3]).y)?.uid).toBe('i4');
    expect(seatAt(room, 2000, 450)).toBeNull(); // a plant is no seat
    expect(seatAt(room, 700, 560)).toBeNull(); // bare floor
    expect(seatAt(room, 2500, 100)).toBeNull(); // above the bed
  });

  it('refuses a seat another avatar holds (a visiting sister), never her own', () => {
    const room = { ...defaultRoom(), items: [at('i1', 'beanbag', 1500, 580), at('i2', 'bed', 2200, 560)], seat: 'i1' };
    const p = middleOf(room.items[0]);
    expect(seatAt(room, p.x, p.y, takenSeats([{ id: 'me', seat: 'i1' }], 'me'))?.uid).toBe('i1');
    const taken = takenSeats([{ id: 'me', seat: 'i1' }, { id: 'sister', seat: 'i1' }, { id: 'pet', seat: null }], 'me');
    expect([...taken]).toEqual(['i1']);
    expect(seatAt(room, p.x, p.y, taken)).toBeNull();
    expect(seatAt(room, middleOf(room.items[1]).x, middleOf(room.items[1]).y, taken)?.uid).toBe('i2');
    expect(takenSeats(undefined, 'me').size).toBe(0);
  });

  it('the pet waits beside the piece she is on: clear of her feet and of the piece, on either side', () => {
    for (const f of FURNITURE.filter((x) => x.seat)) for (const flip of [false, true]) for (const side of [1, -1]) {
      const item = { ...at('i1', f.id, 1500, 560), flip };
      const pet = petBeside(item, side);
      expect(Math.sign(pet.x - item.x), f.id).toBe(side);
      expect(Math.abs(pet.x - item.x) - 50, f.id).toBeGreaterThanOrEqual(f.w / 2); // 50 = half the pet
      expect(Math.abs(pet.x - seatSpot(item).x) - 50, f.id).toBeGreaterThanOrEqual(85); // half of her, legs out
      expect(clampFloorPoint(pet.x, pet.y)).toEqual(pet);
    }
  });

  it('the pet takes the other side at an end wall, or where her sister sits', () => {
    expect(petBeside(at('i1', 'bed', WIDE_W - 240, 560), 1).x).toBeLessThan(WIDE_W - 440);
    expect(petBeside(at('i1', 'bed', 240, 560), -1).x).toBeGreaterThan(440);
    const chair = at('i1', 'egg-chair', 1500, 560);
    expect(petBeside(chair, 1, [1690]).x).toBeLessThan(1500);
    expect(petBeside(chair, 1, [1690, 1310]).x).toBeGreaterThan(1500); // both taken: the side it wanted
  });

  it('saves and loads her seat with the layout', () => {
    const a = { ...defaultRoom(), seat: 'i2' }; // the starter bed
    expect(normalizeRoom(a)).toEqual(a);
    saveRoom('room-test-seat', a);
    expect(loadRoom('room-test-seat')).toEqual(a);
    expect(loadRoom('room-test-seat').seat).toBe('i2');
    const recolour = EXTRA_FURNITURE.find((f) => f.base === 'beanbag' || f.base === 'egg-chair');
    const b = { ...defaultRoom(), items: [...defaultRoom().items, at('i9', recolour.id, 2200, 580)], seat: 'i9' };
    saveRoom('room-test-seat', b);
    expect(loadRoom('room-test-seat').seat).toBe('i9');
  });

  it('reads a missing, deleted, unsittable or junk seat as standing (null)', () => {
    const items = defaultRoom().items;
    expect(normalizeRoom({ v: 2, bg: 'bedroom', items }).seat).toBeNull(); // no field: a layout from before seats
    expect(normalizeRoom({ v: 2, bg: 'bedroom', items, seat: 'i77' }).seat).toBeNull(); // that piece was deleted
    expect(normalizeRoom({ v: 2, bg: 'bedroom', items, seat: 'i3' }).seat).toBeNull(); // the plant
    for (const junk of [42, true, {}, [], '', null]) expect(normalizeRoom({ v: 2, bg: 'bedroom', items, seat: junk }).seat).toBeNull();
    expect(validSeat(items, 'i1')).toBe('i1'); // the rug
    // a stored seat whose piece is gone loads standing, with the rest of the room intact
    saveRoom('room-test-seat-gone', { v: 2, bg: 'bedroom', items: items.filter((i) => i.uid !== 'i2'), seat: 'i2' });
    const r = loadRoom('room-test-seat-gone');
    expect(r.seat).toBeNull();
    expect(r.items).toHaveLength(3);
  });

  it('is an optional field of layout v2: no version bump, and v1 / v2 layouts from before it still load', () => {
    expect(LAYOUT_V).toBe(2);
    const v1 = { v: 1, bg: 'bedroom', items: [{ uid: 'i1', id: 'bed', x: 715, y: 545, z: 0, flip: false }] };
    const m1 = normalizeRoom(v1);
    expect(m1.v).toBe(2);
    expect(m1.items[0].x).toBe(715 + MID_X);
    expect(m1.seat).toBeNull();
    const v1seat = normalizeRoom({ ...v1, seat: 'i1' }); // the field is understood on any known version
    expect(v1seat.seat).toBe('i1');
    const v2 = { v: 2, bg: 'bedroom', items: defaultRoom().items };
    expect(normalizeRoom(v2)).toEqual(defaultRoom());
    expect(migrateRoom(v2)).toBe(v2);
  });
});

function webpSize(b) {
  const kind = b.toString('ascii', 12, 16);
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)]; }
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  return null;
}
