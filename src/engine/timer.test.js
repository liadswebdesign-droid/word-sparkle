import { describe, expect, it } from 'vitest';
import { IDLE_MS, createTimer, israelDay } from './timer.js';
import { createStore, memoryBackend } from '../lib/store.js';

const MIN = 60 * 1000;
// 2026-12-14 10:00 in Israel (UTC+2 in winter).
const T0 = Date.UTC(2026, 11, 14, 8, 0, 0);

const setup = (opts = {}) => {
  const store = createStore(memoryBackend());
  const storage = store.profileStore('girl-a');
  const events = [];
  const make = () => {
    const t = createTimer({ limitMin: 30, storage, ...opts });
    t.onEvent((e) => events.push(e.type));
    return t;
  };
  return { store, storage, events, make };
};

/** Active play: a tap every 20 s and a tick every second, for `minutes`. Returns the end time. */
function play(timer, from, minutes) {
  const end = from + minutes * MIN;
  for (let t = from + 1000; t <= end; t += 1000) {
    if ((t - from) % 20000 === 0) timer.activity(t);
    else timer.tick(t);
  }
  return end;
}

describe('daily timer', () => {
  it('warns at 25 minutes and reaches the limit at 30', () => {
    const { events, make } = setup();
    const timer = make();
    timer.startSession(T0);
    let t = play(timer, T0, 24.9);
    expect(events).toEqual([]);
    t = play(timer, t, 0.2);
    expect(events).toEqual(['warn25']);
    expect(timer.canStartNewItem(t)).toBe(true);
    t = play(timer, t, 4.8);
    expect(events).toEqual(['warn25']);
    t = play(timer, t, 0.2);
    expect(events).toEqual(['warn25', 'limit']);
    expect(timer.canStartNewItem(t)).toBe(false);
    expect(timer.minutesLeft(t)).toBe(0);
    play(timer, t, 2); // keeps counting (the item in progress finishes) but never fires again
    expect(events).toEqual(['warn25', 'limit']);
  });

  it('counts nothing while the page is hidden', () => {
    const { make } = setup();
    const timer = make();
    timer.startSession(T0);
    let t = play(timer, T0, 5);
    timer.setVisible(false, t);
    for (let i = 1; i <= 600; i++) timer.tick(t + i * 1000); // 10 minutes in the background
    t += 600 * 1000;
    expect(timer.minutesUsed(t)).toBeCloseTo(5, 5);
    timer.setVisible(true, t);
    t = play(timer, t, 1);
    expect(timer.minutesUsed(t)).toBeCloseTo(6, 5);
  });

  it('pauses 60 s after the last input and resumes on input', () => {
    const { make } = setup();
    const timer = make();
    timer.startSession(T0);
    // No input at all for 5 minutes: only the first IDLE_MS count.
    for (let i = 1; i <= 300; i++) timer.tick(T0 + i * 1000);
    let t = T0 + 300 * 1000;
    expect(timer.minutesUsed(t) * MIN).toBe(IDLE_MS);
    timer.activity(t); // she taps again
    for (let i = 1; i <= 30; i++) timer.tick(t + i * 1000);
    t += 30 * 1000;
    expect(timer.minutesUsed(t) * MIN).toBe(IDLE_MS + 30 * 1000);
  });

  it('a parent extension adds today\'s minutes and re-arms both events', () => {
    const { events, make } = setup();
    const timer = make();
    timer.startSession(T0);
    let t = play(timer, T0, 30.1);
    expect(events).toEqual(['warn25', 'limit']);
    expect(timer.extend(10, t)).toBeCloseTo(9.9, 5);
    expect(timer.canStartNewItem(t)).toBe(true);
    expect(timer.limitToday(t)).toBe(40);
    t = play(timer, t, 5);
    expect(events).toEqual(['warn25', 'limit', 'warn25']);
    t = play(timer, t, 5);
    expect(events).toEqual(['warn25', 'limit', 'warn25', 'limit']);
  });

  it('rolls over at Israel midnight, not UTC midnight', () => {
    // 22:30 UTC on 14 Dec = 00:30 on 15 Dec in Israel: already "tomorrow" there while still the 14th in UTC.
    const lateUtc = Date.UTC(2026, 11, 14, 22, 30);
    expect(new Date(lateUtc).toISOString().slice(0, 10)).toBe('2026-12-14');
    expect(israelDay(lateUtc)).toBe('2026-12-15');
    expect(israelDay(Date.UTC(2026, 11, 14, 21, 59))).toBe('2026-12-14'); // 23:59 in Israel
    expect(israelDay(Date.UTC(2026, 6, 14, 21, 0))).toBe('2026-07-15'); // summer time, UTC+3: 00:00 on 15 Jul

    const { events, make } = setup();
    const timer = make();
    const evening = Date.UTC(2026, 11, 14, 21, 20); // 23:20 in Israel
    timer.startSession(evening);
    let t = play(timer, evening, 30.1);
    expect(events).toContain('limit');
    expect(timer.canStartNewItem(t)).toBe(false);
    // 00:30 Israel time: a fresh day.
    expect(timer.minutesUsed(lateUtc)).toBe(0);
    expect(timer.canStartNewItem(lateUtc)).toBe(true);
    const fresh = make();
    fresh.startSession(lateUtc);
    t = play(fresh, lateUtc, 1);
    expect(fresh.minutesUsed(t)).toBeCloseTo(1, 5);
  });

  it('survives an app kill: a re-created timer continues from the stored minutes', () => {
    const { storage, make, events } = setup();
    const first = make();
    first.startSession(T0);
    let t = play(first, T0, 26); // warned, then the app is killed (no endSession)
    expect(events).toEqual(['warn25']);
    const second = make(); // a reload
    second.startSession(t + 5000);
    expect(second.minutesUsed(t + 5000)).toBeCloseTo(26, 5);
    expect(events).toEqual(['warn25']); // no second warning after a reload
    t = play(second, t + 5000, 4.1);
    expect(events).toEqual(['warn25', 'limit']);
    // Reloading while over the limit fires 'limit' again on start, so the app opens Rest.
    make().startSession(t + 1000);
    expect(events).toEqual(['warn25', 'limit', 'limit']);
    expect(storage.get('time').day).toBe('2026-12-14');
  });

  it('a clock moved back counts nothing; a jump forward counts at most the idle window', () => {
    const { make } = setup();
    const timer = make();
    timer.startSession(T0);
    let t = play(timer, T0, 2);
    timer.tick(t - 10 * MIN);
    expect(timer.minutesUsed(t)).toBeCloseTo(2, 5);
    timer.tick(t - 10 * MIN + 3 * 60 * MIN); // +3 h jump
    expect(timer.minutesUsed(t) * MIN).toBeLessThanOrEqual(2 * MIN + IDLE_MS);
  });

  it('follows a limit getter (the parent changed the limit) and keeps girls apart', () => {
    const store = createStore(memoryBackend());
    let limit = 30;
    const a = createTimer({ limitMin: () => limit, storage: store.profileStore('a') });
    const b = createTimer({ limitMin: () => limit, storage: store.profileStore('b') });
    a.startSession(T0);
    const t = play(a, T0, 16);
    expect(a.canStartNewItem(t)).toBe(true);
    limit = 15;
    expect(a.canStartNewItem(t)).toBe(false);
    expect(b.minutesUsed(t)).toBe(0);
    expect(b.canStartNewItem(t)).toBe(true);
  });
});
