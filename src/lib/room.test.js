import { describe, expect, it } from 'vitest';
import {
  FLOOR_Y, FURNITURE, MAX_ITEMS, SEAM, VISIBLE_X, WALL_BOTTOM, clampFloorPoint, defaultRoom, furniture, inventory, loadRoom,
  makeItem, normalizeRoom, saveRoom, snap, sortedItems, zOf,
} from './room.js';

describe('room', () => {
  it('has a valid cosy default room', () => {
    const r = defaultRoom();
    expect(r.v).toBe(1);
    expect(r.bg).toBe('bedroom');
    expect(r.items.map((i) => i.id).sort()).toEqual(['bed', 'nightlight', 'plant', 'rug']);
    expect(new Set(r.items.map((i) => i.uid)).size).toBe(r.items.length);
    expect(normalizeRoom(r)).toEqual(r); // already snapped, nothing to repair
  });

  it('knows 12 pieces, all owned for now', () => {
    expect(FURNITURE).toHaveLength(12);
    expect(inventory('whoever')).toHaveLength(12);
  });

  it('round-trips a layout per profile and keeps two profiles apart', () => {
    const a = defaultRoom();
    a.items.push(snap({ uid: 'i9', id: 'desk', x: 300, y: 600, z: 0, flip: true }));
    saveRoom('room-test-a', a);
    expect(loadRoom('room-test-a')).toEqual(a);
    expect(loadRoom('room-test-b')).toEqual(defaultRoom()); // b never saved: starter room
    const b = { ...defaultRoom(), items: [snap({ uid: 'i1', id: 'toy-chest', x: 500, y: 500, z: 0, flip: false })] };
    saveRoom('room-test-b', b);
    expect(loadRoom('room-test-a')).toEqual(a);
    expect(loadRoom('room-test-b').items.map((i) => i.id)).toEqual(['toy-chest']);
  });

  it('snap keeps floor items on the floor band and inside the visible width', () => {
    for (const f of FURNITURE.filter((p) => p.kind !== 'wall')) {
      for (const [x, y] of [[-500, -500], [5000, 5000], [500, 100], [500, 429]]) {
        const s = snap({ uid: 'u', id: f.id, x, y, flip: false });
        expect(s.y).toBeGreaterThanOrEqual(FLOOR_Y[0]);
        expect(s.y).toBeLessThanOrEqual(FLOOR_Y[1]);
        expect(s.x - f.w / 2).toBeGreaterThanOrEqual(VISIBLE_X[0]);
        expect(s.x + f.w / 2).toBeLessThanOrEqual(VISIBLE_X[1]);
      }
    }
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
      v: 1, bg: 'bedroom',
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
    let r = { v: 1, bg: 'bedroom', items: [] };
    for (let i = 0; i < MAX_ITEMS + 5; i++) {
      const it = makeItem(r, 'toy-chest', 300 + i, 500);
      if (it) r = { ...r, items: [...r.items, it] };
    }
    expect(r.items).toHaveLength(MAX_ITEMS);
    expect(new Set(r.items.map((i) => i.uid)).size).toBe(MAX_ITEMS);
    expect(makeItem(r, 'bed', 1, 1)).toBeNull();
    expect(normalizeRoom({ v: 1, items: [{ uid: 'x', id: 'ghost', x: 1, y: 1 }, null, { uid: 'y', id: 'bed', x: 9999, y: 9999 }] }).items).toHaveLength(1);
    expect(normalizeRoom('junk')).toEqual(defaultRoom());
    const p = clampFloorPoint(-10, 0);
    expect(p.y).toBe(FLOOR_Y[0]);
    expect(p.x).toBeGreaterThanOrEqual(VISIBLE_X[0]);
  });
});
