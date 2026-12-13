import { describe, it, expect } from 'vitest';
import { createHistory } from './history.js';
import { createLearner } from './learner.js';
import { israelDate, addDays, dateRange } from './days.js';
import stagesJson from '../../content/stages.json';

const memStorage = () => {
  const m = new Map();
  return { get: (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), set: (k, v) => m.set(k, JSON.stringify(v)), m };
};
const evt = (itemId, over = {}) => ({ itemId, kind: 'real', correct: true, firstTry: true, hintsUsed: 0, stage: 1, wordsMastered: 0, ...over });

describe('Israel days', () => {
  it('a UTC instant past Israel midnight is already the next day (winter UTC+2, summer UTC+3)', () => {
    expect(israelDate(Date.UTC(2026, 11, 13, 21, 59))).toBe('2026-12-13');
    expect(israelDate(Date.UTC(2026, 11, 13, 22, 30))).toBe('2026-12-14');
    expect(israelDate(Date.UTC(2026, 6, 1, 20, 59))).toBe('2026-07-01');
    expect(israelDate(Date.UTC(2026, 6, 1, 21, 30))).toBe('2026-07-02');
  });
  it('date arithmetic crosses months and DST', () => {
    expect(addDays('2026-03-25', 7)).toBe('2026-04-01');
    expect(dateRange('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  });
});

describe('daily record', () => {
  it('rolls over at Israel midnight', () => {
    let t = Date.UTC(2026, 11, 13, 21, 30); // 23:30 Israel
    const h = createHistory({ storage: memStorage(), now: () => t });
    h.addMinutes(5);
    t = Date.UTC(2026, 11, 13, 22, 30); // 00:30 Israel, still 13 Dec in UTC
    h.addMinutes(3);
    expect(h.dates()).toEqual(['2026-12-13', '2026-12-14']);
    expect(h.day('2026-12-13').minutes).toBe(5);
    expect(h.day('2026-12-14').minutes).toBe(3);
  });
  it('minutes accumulate within a day', () => {
    const h = createHistory({ storage: memStorage(), now: () => Date.UTC(2026, 11, 13, 10) });
    h.addMinutes(2.5);
    h.addMinutes(10);
    expect(h.day('2026-12-13').minutes).toBe(12.5);
    expect(() => h.addMinutes(-1)).toThrow(RangeError);
  });
  it('series fills days without play with null', () => {
    let t = Date.UTC(2026, 11, 13, 10);
    const h = createHistory({ storage: memStorage(), now: () => t });
    h.addMinutes(4);
    t += 3 * 86400000;
    h.addMinutes(6);
    const s = h.series('2026-12-12', '2026-12-17');
    expect(s.map((r) => r && r.minutes)).toEqual([null, 4, null, null, 6, null]);
  });
  it('counts items, first tries, hints, real vs nonsense accuracy and the hardest items', () => {
    const h = createHistory({ storage: memStorage(), now: () => Date.UTC(2026, 11, 13, 10) });
    h.onRecord(evt('cat'));
    h.onRecord(evt('hat', { firstTry: false, hintsUsed: 2 }));
    h.onRecord(evt('blad', { kind: 'nonsense' }));
    h.onRecord(evt('fosp', { kind: 'nonsense', correct: false, firstTry: false, hintsUsed: 3, stage: 2, wordsMastered: 7 }));
    expect(h.day('2026-12-13')).toEqual({
      date: '2026-12-13', stage: 2, wordsMastered: 7, minutes: 0, items: 4, firstTry: 2, hints: 5,
      realAcc: 0.5, nonsenseAcc: 0.5, hardest: ['fosp', 'hat'],
    });
  });
  it('a new day carries stage and wordsMastered forward', () => {
    let t = Date.UTC(2026, 11, 13, 10);
    const h = createHistory({ storage: memStorage(), now: () => t });
    h.onRecord(evt('cat', { stage: 3, wordsMastered: 12 }));
    t += 86400000;
    h.addMinutes(1);
    expect(h.day('2026-12-14')).toMatchObject({ stage: 3, wordsMastered: 12, items: 0, realAcc: null });
  });
  it('toSyncPayload has exactly the record fields, and null for a day with no record', () => {
    const h = createHistory({ storage: memStorage(), now: () => Date.UTC(2026, 11, 13, 10) });
    h.onRecord(evt('cat'));
    expect(Object.keys(h.toSyncPayload('2026-12-13'))).toEqual(
      ['date', 'stage', 'wordsMastered', 'minutes', 'items', 'firstTry', 'hints', 'realAcc', 'nonsenseAcc', 'hardest']);
    expect(h.toSyncPayload('2026-12-01')).toBeNull();
  });
  it('takes learner events end to end and survives a reload', () => {
    const storage = memStorage();
    const now = () => Date.UTC(2026, 11, 13, 10);
    const L = createLearner({ storage, stages: stagesJson.stages, now });
    createHistory({ storage, now }).onRecord(L.record('cat', { correct: true, firstTry: true, hintsUsed: 0, kind: 'real' }));
    expect(createHistory({ storage, now }).day('2026-12-13')).toMatchObject({ items: 1, firstTry: 1, realAcc: 1, stage: 0 });
  });
});
