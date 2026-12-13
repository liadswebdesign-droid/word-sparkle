// Daily progress record (PLAN T3.3 "Daily record", read by the parent charts in T6.1 and synced in T5.1).
// One record per girl per Israel-local day, kept in that girl's injected storage from her first day of play:
//   { date, stage, wordsMastered, minutes, items, firstTry, hints, realAcc, nonsenseAcc, hardest: [itemId] }
// realAcc / nonsenseAcc are first-try success rates (0..1, null before any item of that kind); hardest lists up to 5
// item ids with the most hints and misses that day. Raw counters live beside the record in storage, never in it.
import { israelDate, dateRange } from './days.js';

const INDEX = 'history:index';
const dayKey = (date) => `history:day:${date}`;
const HARDEST = 5;
const clone = (x) => JSON.parse(JSON.stringify(x));
const PUBLIC = ['date', 'stage', 'wordsMastered', 'minutes', 'items', 'firstTry', 'hints', 'realAcc', 'nonsenseAcc', 'hardest'];
const publicView = (rec) => {
  if (!rec) return null;
  const out = Object.fromEntries(PUBLIC.map((k) => [k, clone(rec[k] ?? null)]));
  out.minutes = Math.round((rec.minutes || 0) * 100) / 100; // stored raw: the timer adds a second at a time
  return out;
};

/** createHistory({ storage, now }) -> history for one girl. */
export function createHistory({ storage, now = Date.now }) {
  if (!storage || typeof storage.get !== 'function' || typeof storage.set !== 'function') {
    throw new TypeError('createHistory: storage must have get(key) and set(key, value)');
  }
  const index = () => storage.get(INDEX) ?? [];
  const read = (date) => {
    const r = storage.get(dayKey(date));
    return r ? clone(r) : null;
  };
  const write = (rec) => storage.set(dayKey(rec.date), clone(rec));

  // today's record; a new Israel day starts a new record carrying stage and wordsMastered forward
  function current(date = israelDate(now())) {
    const existing = read(date);
    if (existing) return existing;
    const dates = index();
    const prevDate = dates.filter((d) => d < date).pop();
    const prev = prevDate ? read(prevDate) : null;
    const rec = {
      date, stage: prev?.stage ?? null, wordsMastered: prev?.wordsMastered ?? 0, minutes: 0, items: 0, firstTry: 0,
      hints: 0, realAcc: null, nonsenseAcc: null, hardest: [], counts: { real: [0, 0], nonsense: [0, 0], miss: {} },
    };
    storage.set(INDEX, [...dates, date].sort());
    write(rec);
    return rec;
  }

  /** Feed every learner.record() event here. */
  function onRecord(evt) {
    if (!evt || typeof evt.itemId !== 'string') throw new TypeError('onRecord: expects the event learner.record() returns');
    const rec = current(evt.date ?? israelDate(now()));
    const hints = Math.max(0, evt.hintsUsed | 0);
    const ok = !!evt.correct && !!evt.firstTry && hints === 0;
    rec.items++;
    if (ok) rec.firstTry++;
    rec.hints += hints;
    if (evt.kind === 'real' || evt.kind === 'nonsense') {
      const c = rec.counts[evt.kind];
      c[1]++;
      if (ok) c[0]++;
      rec[evt.kind === 'real' ? 'realAcc' : 'nonsenseAcc'] = Math.round((c[0] / c[1]) * 1000) / 1000;
    }
    const score = hints + (ok ? 0 : 1);
    if (score > 0) {
      rec.counts.miss[evt.itemId] = (rec.counts.miss[evt.itemId] ?? 0) + score;
      rec.hardest = Object.entries(rec.counts.miss).sort((a, b) => b[1] - a[1]).slice(0, HARDEST).map(([id]) => id);
    }
    if (Number.isInteger(evt.stage)) rec.stage = evt.stage;
    if (Number.isInteger(evt.wordsMastered)) rec.wordsMastered = evt.wordsMastered;
    write(rec);
    return publicView(rec);
  }

  /** Add active-play minutes (from the timer) to today's record. */
  function addMinutes(n) {
    if (!Number.isFinite(n) || n < 0) throw new RangeError('addMinutes: n must be a number >= 0');
    const rec = current();
    rec.minutes += n;
    write(rec);
    return publicView(rec);
  }

  return {
    onRecord,
    addMinutes,
    /** The record for one date, or null. */
    day: (date) => publicView(read(date)),
    /** One entry per date from fromDate to toDate inclusive: the record, or null for a day she did not play. */
    series: (fromDate, toDate) => dateRange(fromDate, toDate).map((d) => publicView(read(d))),
    /** All dates that have a record, oldest first. */
    dates: () => index().slice(),
    /** The value to write at /families/{fid}/progress/{uid}/{date} (T5.1), or null when that day has no record. */
    toSyncPayload: (date) => publicView(read(date)),
  };
}
