import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  FLOOR_Y, FURNITURE, LAYOUT_V, MAX_ITEMS, MID_X, ROOMS, ROOM_W, ROOM_X, SEAM, WALL_BOTTOM, WIDE_ART, WIDE_W, clampFloorPoint,
  defaultRoom, furniture, inventory, loadRoom, makeItem, migrateRoom, normalizeRoom, saveRoom, snap, sortedItems, zOf,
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
    expect(Object.keys(r).sort()).toEqual(['bg', 'items', 'v']);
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

function webpSize(b) {
  const kind = b.toString('ascii', 12, 16);
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)]; }
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  return null;
}
