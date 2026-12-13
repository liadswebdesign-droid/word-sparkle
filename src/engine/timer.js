// The daily play limit (PLAN T2.1, constraint 11). Pure: no DOM, no global clock; lib/useDailyTimer.js wires it to
// the page. Counts ACTIVE play only:
//   - nothing counts while the page is hidden (setVisible(false));
//   - time counts for up to IDLE_MS after the last touch/click/key (activity()), then pauses until the next input.
// State lives in `storage` under `key` for the current Israel-local day, {day, usedMs, extraMin, warnedFor,
// limitedFor}, and is re-read on every call, so the app can be killed at any moment, and a second timer object for
// the same girl (the parent screen extending her day) never fights with the live one.
// Clock changes: a clock moved back counts nothing; a jump forward counts at most IDLE_MS past the last input.
// Moving the device date to tomorrow does start a fresh day (that needs the device settings, a grown-up's job).
//
// Events (onEvent(cb), cb({type, minutesLeft})):
//   'warn25' once at limit - WARN_BEFORE_MIN (25 of 30 by default): the companion says "one more quest".
//   'limit'  once when the limit is reached, and again on startSession() while over it. From then on
//            canStartNewItem() is false; the item in progress is allowed to finish.
// An extend() raises today's limit, so both events can fire again at the new limit.

export const IDLE_MS = 60 * 1000;
export const WARN_BEFORE_MIN = 5;
const MIN = 60 * 1000;

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' });
/** 'YYYY-MM-DD' of a moment in Israel local time (rolls over at Israel midnight, whatever the device's zone). */
export const israelDay = (ms) => dayFormat.format(new Date(ms));

/**
 * @param {object} o
 * @param {number|(() => number)} [o.limitMin=30] daily limit in minutes, or a getter (the parent may change it live)
 * @param {() => number} [o.now=Date.now] the clock used when a method gets no time
 * @param {{get(key: string, fallback?: any): any, set(key: string, value: any): void}} o.storage e.g. profileStore(id)
 * @param {string} [o.key='time']
 * @param {(ms: number, t: number) => void} [o.onActive] gets every stretch of active play at the moment it is stored,
 *   so a consumer (the daily history) counts exactly what usedMs counts, once
 */
export function createTimer({ limitMin = 30, now = Date.now, storage, key = 'time', onActive }) {
  if (!storage) throw new Error('createTimer needs a storage');
  const limitOf = () => Number(typeof limitMin === 'function' ? limitMin() : limitMin) || 0;
  const listeners = new Set();
  let running = false;
  let visible = true;
  let lastTick = 0;
  let lastInput = 0;

  const fresh = (day) => ({ day, usedMs: 0, extraMin: 0, warnedFor: null, limitedFor: null });
  function read(t) {
    const day = israelDay(t);
    const s = storage.get(key, null);
    if (!s || typeof s !== 'object' || s.day !== day) return fresh(day);
    return {
      ...fresh(day),
      ...s,
      usedMs: Math.max(0, Number(s.usedMs) || 0),
      extraMin: Math.max(0, Number(s.extraMin) || 0),
    };
  }
  const totalMin = (s) => limitOf() + s.extraMin;
  const leftMin = (s) => Math.max(0, totalMin(s) - s.usedMs / MIN);

  /** Marks crossed thresholds on `s`; returns the event types to emit. */
  function crossings(s) {
    const total = totalMin(s);
    const used = s.usedMs / MIN;
    const out = [];
    if (used >= total) {
      if (s.limitedFor !== total) {
        s.limitedFor = total;
        s.warnedFor = total; // no late "one more quest" after the rest has started
        out.push('limit');
      }
    } else if (used >= total - WARN_BEFORE_MIN && s.warnedFor !== total) {
      s.warnedFor = total;
      out.push('warn25');
    }
    return out;
  }
  const emit = (types, s) => {
    for (const type of types) for (const cb of [...listeners]) cb({ type, minutesLeft: leftMin(s) });
  };

  /** Counts the active time since the last tick. Call it about once a second while running. */
  function tick(t = now()) {
    if (!running) return;
    if (t < lastTick) {
      // The clock moved back: count nothing, carry on from the new time.
      lastTick = t;
      lastInput = Math.min(lastInput, t);
      return;
    }
    const activeUntil = visible ? lastInput + IDLE_MS : lastTick;
    const counted = Math.max(0, Math.min(t, activeUntil) - lastTick);
    lastTick = t;
    const s = read(t);
    s.usedMs += counted;
    const events = crossings(s);
    storage.set(key, s);
    if (counted > 0) onActive?.(counted, t);
    emit(events, s);
  }

  return {
    /** Starts counting for this girl (she just opened a timed screen). Emits 'limit' at once if she is over. */
    startSession(t = now()) {
      running = true;
      visible = true;
      lastTick = t;
      lastInput = t;
      const s = read(t);
      const events = crossings(s);
      if (!events.includes('limit') && s.usedMs / MIN >= totalMin(s)) events.push('limit');
      storage.set(key, s);
      emit(events, s);
    },
    /** Counts up to `t` and stops (she left the timed screens). */
    endSession(t = now()) {
      tick(t);
      running = false;
    },
    tick,
    /** A touch, click or key: resumes an idle pause. */
    activity(t = now()) {
      tick(t);
      lastInput = t;
    },
    /** Page shown/hidden (visibilitychange). Hidden time never counts; coming back counts as input. */
    setVisible(v, t = now()) {
      if (!v) {
        tick(t);
        visible = false;
        return;
      }
      visible = true;
      lastTick = t;
      lastInput = t;
    },
    /** Minutes of play left today (a float, never below 0). For grown-ups' screens only, never shown to the child. */
    minutesLeft(t = now()) {
      return leftMin(read(t));
    },
    /** Minutes played today (float). */
    minutesUsed(t = now()) {
      return read(t).usedMs / MIN;
    },
    /** Today's limit including extensions. */
    limitToday(t = now()) {
      return totalMin(read(t));
    },
    /** False once today's limit is reached. Check it before starting the next reading item. */
    canStartNewItem(t = now()) {
      const s = read(t);
      return s.usedMs / MIN < totalMin(s);
    },
    /** Adds minutes to today only (the parent's +10 / +15). Returns the minutes left. */
    extend(min, t = now()) {
      const s = read(t);
      s.extraMin += Math.max(0, Number(min) || 0);
      storage.set(key, s);
      return leftMin(s);
    },
    /** cb({type: 'warn25' | 'limit', minutesLeft}); returns an unsubscribe function. */
    onEvent(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    get running() {
      return running;
    },
  };
}
