import { describe, expect, it } from 'vitest';
import { BOTTOM, LOOKS, TOP, lookAt, shift, warp } from './turn.js';
import { mirrored } from './view.js';

describe('she turns by way of looking at us', () => {
  it('the looks go from left to right, and the nearest one is shown', () => {
    expect(LOOKS.map(lookAt)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(LOOKS[lookAt(0)]).toBe(0);
    expect(lookAt(-3)).toBe(0);
    expect(lookAt(3)).toBe(LOOKS.length - 1);
  });

  it('the picture never folds over itself', () => {
    for (let y = TOP; y < BOTTOM; y += 8) for (let x = 1; x < 512; x++) {
      const step = shift(x, y) - shift(x - 1, y); // at 1 two neighbours would change places
      expect(Math.abs(step)).toBeLessThan(0.75);
    }
  });

  it('her face moves more than her buttons, and the outline of her body stays', () => {
    expect(shift(254, 200)).toBeGreaterThan(shift(254, 400));
    expect(shift(254, 400)).toBeGreaterThan(15);
    for (const x of [100, 400]) expect(Math.abs(shift(x, 480))).toBeLessThan(1);
  });

  it('a dot on her nose goes the way she looks; from the front nothing changes', () => {
    const [w, h] = [64, 92];
    const src = new Uint8ClampedArray(w * h * 4);
    const row = Math.round(((200 - TOP) / 512) * 64);
    src.set([200, 10, 10, 255], (row * w + 31) * 4);
    const where = (look) => {
      const out = warp(src, new Uint8ClampedArray(src.length), w, h, look);
      let best = 0;
      for (let x = 0; x < w; x++) if (out[(row * w + x) * 4 + 3] > out[(row * w + best) * 4 + 3]) best = x;
      return best;
    };
    expect(where(0)).toBe(31);
    expect(where(1)).toBeGreaterThan(34);
    expect(where(-1)).toBeLessThan(28);
  });

  it('a mirrored picture is never thin', () => {
    for (let f = -1; f <= 1; f += 0.05) expect(Math.abs(mirrored(f))).toBeGreaterThanOrEqual(0.84);
    expect(mirrored(1)).toBe(1);
    expect(mirrored(-1)).toBe(-1);
  });
});
