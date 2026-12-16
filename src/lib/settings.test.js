import { describe, expect, it } from 'vitest';
import { createTimer } from '../engine/timer.js';
import { DEFAULT_LIMIT_MIN, dailyLimitMin } from './settings.js';

const memory = () => {
  const m = new Map();
  return { get: (k, d) => (m.has(k) ? JSON.parse(m.get(k)) : d), set: (k, v) => m.set(k, JSON.stringify(v)) };
};

describe('the daily limit switch', () => {
  it('on: the saved limit applies', () => {
    expect(dailyLimitMin(true)).toBe(DEFAULT_LIMIT_MIN);
  });

  it('off: never warns or stops, also for a girl who already hit today’s limit, and still counts minutes', () => {
    const storage = memory();
    let t = Date.UTC(2026, 11, 16, 8);
    const before = createTimer({ limitMin: 30, storage });
    const play = (timer, min) => {
      timer.startSession(t);
      for (let i = 0; i < min * 60; i++) timer.activity((t += 1000));
      timer.endSession(t);
    };
    play(before, 31);
    expect(before.canStartNewItem(t)).toBe(false);

    const timer = createTimer({ limitMin: () => dailyLimitMin(false), storage });
    const events = [];
    timer.onEvent((e) => events.push(e.type));
    play(timer, 120);
    expect(events).toEqual([]);
    expect(timer.canStartNewItem(t)).toBe(true);
    expect(Math.round(timer.minutesUsed(t))).toBe(151);
  });
});
