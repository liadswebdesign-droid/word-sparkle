// Learner model (PLAN T3.3, BP-D): first-try tracking, mastery, spaced review, item choice, level signal, hint ladder.
// Pure: all state goes through the injected storage ({ get(key), set(key, value) }), all time through now().
import { israelDate, addDays } from './days.js';
import { itemWords } from '../lib/itemwords.js';
import { isTyped } from '../lib/typed.js';
import { createRng } from '../play/rng.js';

export const KINDS = ['real', 'nonsense', 'heart', 'meaning'];
export const REVIEW_OFFSETS = [1, 3, 7]; // days after the item was learned (BP-D: next day, ~3 days, ~1 week)
export const ROLLING = 10; // the level window: the rate is measured over the last 10 items she read (typed ones never count)
export const CONFIDENCE_BELOW = 0.75; // below this: prefer items she already knows
export const ADVANCE_AT = 0.9; // at or above this over a full window: signal 'up' (the target band is 80-90%, so 90%+ = too easy)
export const SKIP_AT = 1; // a perfect window: up two stages (one, after a step back)
export const BACK_MISSES = 5; // this many misses in the window: quietly back one stage (a full window would be under 60%)
export const WEAK_BELOW = 0.8; // a pattern under 80% first-try is weak (the 80-90% target band starts here)
export const TAP_DOWN_RATIO = 1 / 3; // more than a third of a passage tapped -> 'down'
// shortcut: a "passage" is any record with 3+ words; switch to an explicit kind if content needs 2-word passages.
export const PASSAGE_MIN_WORDS = 3;
export const REST_ITEMS = 8; // a word rests this many items before it comes back, in any game
export const READING_RUN = 3; // at most this many reading items in a row while a typed one fits
export const TYPING_RUN = 5; // and this many typed ones while a reading item fits
const REQUEUE_GAP = 2; // a re-queued item comes back after this many other items, or one more (see nextItem)
const REQUEUES_A_DAY = 2; // and at most this often in a day: after that it waits for its review
const KEY = 'learner';
const clone = (x) => JSON.parse(JSON.stringify(x));
const fresh = () => ({ v: 1, stage: 0, count: 0, lastId: null, items: {}, patterns: {}, recent: [], sinceMove: 0, steppedBack: false, served: [], lastPassage: null, requeue: [], levelUps: [] });
const pushDay = (days, d) => (days.includes(d) ? days : [...days, d].slice(-7));

/**
 * createLearner({ storage, stages, now }) -> learner. One learner per girl (pass that girl's profile storage).
 * stages: the stages array from content/stages.json (used for the stage bounds).
 */
export function createLearner({ storage, stages, now = Date.now, rng = Math.random }) {
  if (!storage || typeof storage.get !== 'function' || typeof storage.set !== 'function') {
    throw new TypeError('createLearner: storage must have get(key) and set(key, value)');
  }
  if (!Array.isArray(stages) || stages.length === 0) throw new TypeError('createLearner: stages must be a non-empty array');
  const maxStage = stages.length - 1;
  const stored = storage.get(KEY);
  let state = stored && stored.v === 1 ? clone(stored) : fresh();
  // A save from before the 10-item window holds up to 20 entries and no sinceMove: the last 10 still give her rate, but
  // only new items move her stage, so the first item after the update never does.
  state.recent = (Array.isArray(state.recent) ? state.recent : []).slice(-ROLLING);
  state.sinceMove ??= 0;
  state.served ??= []; // [{ id, words, date, typed }] of the last REST_ITEMS items
  state.seed ??= Math.floor(rng() * 0x7fffffff); // her own order of new items
  let confidenceAt = -2; // state.count when nextItem last gave a confidence item
  const save = () => storage.set(KEY, clone(state));
  const today = () => israelDate(now());

  const rolling = () => (state.recent.length ? state.recent.filter(Boolean).length / state.recent.length : null);
  /** A full window of items since her stage last moved: only then may it move up again. */
  const windowFull = () => state.sinceMove >= ROLLING;
  const misses = () => state.recent.slice(state.recent.length - state.sinceMove).filter((x) => !x).length;
  function moveTo(stage) {
    state.stage = stage;
    state.lastPassage = null;
    state.recent = [];
    state.sinceMove = 0;
  }
  const wordsMastered = () =>
    Object.values(state.items).filter((it) => it.mastered && (it.kind === 'real' || it.kind === 'heart')).length;

  /**
   * record(itemId, { correct, firstTry, hintsUsed, tappedWords, totalWords, kind, pattern, stage, typed, probe, words })
   *   -> event for history.onRecord.
   * A first-try success = correct && firstTry && no hints. Anything else is a miss for mastery and review.
   * words: what the item is about (lib/itemwords.js), so that the same word rests before it comes back.
   * typed: she typed the answer (lib/typed.js). probe: an item of the typed challenge (engine/challenge.js), which moves
   * her stage by its own rule: it counts for everything except the level window and the last passage.
   */
  function record(itemId, result) {
    if (typeof itemId !== 'string' || !itemId) throw new TypeError('record: itemId must be a non-empty string');
    const r = result ?? {};
    if (!KINDS.includes(r.kind)) throw new TypeError(`record: kind must be one of ${KINDS.join('|')}, got ${r.kind}`);
    const hintsUsed = Math.max(0, r.hintsUsed | 0);
    const ok = !!r.correct && !!r.firstTry && hintsUsed === 0;
    const date = today();
    const newlyMastered = [];
    let becameMastered = false; // this very result made the item mastered (the only moment a sparkle is earned for it)
    state.requeue = state.requeue.filter((q) => q.date === date); // "this session" = today; tomorrow comes via due

    const it = (state.items[itemId] ??= {
      kind: r.kind, pattern: r.pattern ?? null, seen: 0, ok: 0, okDays: [], mastered: false, learnedOn: null, step: 0, due: null, lastAt: -1,
    });
    it.kind = r.kind;
    if (r.pattern) it.pattern = r.pattern;
    it.seen++;
    it.lastAt = state.count;
    if (ok) {
      it.ok++;
      it.okDays = pushDay(it.okDays, date);
      if (!it.mastered && it.okDays.length >= 2) {
        it.mastered = true;
        becameMastered = true;
      }
      if (it.learnedOn === null) {
        it.learnedOn = date;
        it.step = 0;
        it.due = addDays(date, REVIEW_OFFSETS[0]);
      } else if (it.due && date >= it.due) {
        it.step++;
        if (it.step >= REVIEW_OFFSETS.length) it.due = null; // graduated after the +7 review
        else {
          const planned = addDays(it.learnedOn, REVIEW_OFFSETS[it.step]);
          const tomorrow = addDays(date, 1);
          it.due = planned > tomorrow ? planned : tomorrow;
        }
      }
      state.requeue = state.requeue.filter((q) => q.id !== itemId);
    } else {
      // a miss restarts the review ladder from today: back tomorrow, then +3, +7
      it.learnedOn = date;
      it.step = 0;
      it.due = addDays(date, REVIEW_OFFSETS[0]);
      state.requeue = state.requeue.filter((q) => q.id !== itemId);
      // the companion had to read it (hint 3) or it was never read: again later this session (BP-D)
      const back = it.back?.date === date ? it.back.times : 0;
      if ((!r.correct || hintsUsed >= 3) && back < REQUEUES_A_DAY) {
        it.back = { date, times: back + 1 };
        state.requeue.push({ id: itemId, date, after: state.count + 1 + REQUEUE_GAP }); // + 1: this item itself
      }
    }

    if (r.pattern) {
      const p = (state.patterns[r.pattern] ??= { okDays: [], mastered: false, masteredOn: null, last: [] });
      p.last = [...p.last, ok].slice(-10);
      if (ok) p.okDays = pushDay(p.okDays, date);
      if (!p.mastered && p.okDays.length >= 2) {
        p.mastered = true;
        p.masteredOn = date;
        newlyMastered.push(r.pattern);
      }
    }

    // the level window counts only items at her CURRENT stage: a review of a lower-stage item (r.stage below hers)
    // is easy by design and must not inflate the 90% that moves her up. No r.stage = counted.
    // Typed items stay out, right or wrong: spelling runs behind reading, so it must not move her reading level.
    if (!r.probe && !r.typed && (!Number.isInteger(r.stage) || r.stage >= state.stage)) {
      state.recent = [...state.recent, ok].slice(-ROLLING);
      state.sinceMove = Math.min(ROLLING, state.sinceMove + 1);
    }
    const total = r.totalWords | 0;
    if (!r.probe && total >= PASSAGE_MIN_WORDS) state.lastPassage = { itemId, tapped: Math.max(0, r.tappedWords | 0), total, date };
    state.lastId = itemId;
    state.served = [...state.served, { id: itemId, words: r.words ?? [], date, typed: !!r.typed }].slice(-REST_ITEMS);
    state.count++;
    save();
    return {
      itemId, date, kind: r.kind, pattern: r.pattern ?? null, correct: !!r.correct, firstTry: ok, hintsUsed,
      stage: state.stage, wordsMastered: wordsMastered(), newlyMastered, itemMastered: becameMastered,
    };
  }

  /** A pattern is mastered after first-try successes on two separate Israel-local days. */
  const isMastered = (pattern) => !!state.patterns[pattern]?.mastered;

  /** 'down' | 'stay' | 'up'. down: the last passage had more than a third of its words tapped. up: 90%+ over 10 items. */
  function levelSignal() {
    const lp = state.lastPassage;
    if (lp && lp.tapped / lp.total > TAP_DOWN_RATIO) return 'down';
    const rate = rolling();
    if (windowFull() && rate >= ADVANCE_AT && state.stage < maxStage) return 'up';
    return 'stay';
  }

  /**
   * advanceIfReady() -> { from, to } | null: the move UP to celebrate. If levelSignal() is 'up' (10 items at her stage,
   * 90%+), moves her up one stage, or two after a perfect window, never past the last, and logs { date, to } in
   * state.levelUps for the parent area. With 5 misses in the window she goes back one stage instead (never below 0), and
   * that is silent: it returns null and logs nothing. After a step back a perfect window is worth one stage, until she
   * has moved up once. Every move clears the window, so the next one is decided by fresh items only. Call it BETWEEN
   * items, never mid-item: lib/session.js finish() does, and the quest steps call it after a step too. Show the child no
   * numbers or stage names (the twins must not compare levels).
   */
  function advanceIfReady() {
    if (misses() >= BACK_MISSES && state.stage > 0) {
      moveTo(state.stage - 1);
      state.steppedBack = true;
      save();
      return null;
    }
    if (levelSignal() !== 'up') return null;
    const from = state.stage;
    const by = rolling() >= SKIP_AT && !state.steppedBack ? 2 : 1;
    state.steppedBack = false;
    raiseTo(from + by);
    return { from, to: state.stage };
  }

  /** Moves her up to `stage` (never past the last) and logs it for the parent area. Never lowers her. */
  function raiseTo(stage) {
    const to = Math.min(maxStage, stage);
    if (to <= state.stage) return;
    moveTo(to);
    state.levelUps = [...(state.levelUps ?? []), { date: today(), to }];
    save();
  }

  /**
   * Was this item, or its word (lib/itemwords.js) in any other game, one of the last REST_ITEMS items today? Yesterday's
   * are not in the way of their review.
   */
  function wasRecent(x) {
    const words = itemWords(x);
    const date = today();
    return state.served.some((v) => v.date === date && (v.id === x.id || v.words.some((w) => words.includes(w))));
  }

  /**
   * nextItem(pool) -> { item, reason, advance } | null. pool: [{ id, kind, pattern?, stage?, game?, answer?, text? }].
   * Order: re-queued misses (later this session) -> confidence items when the rolling rate is under 75% ->
   * due reviews -> weak patterns -> new items -> least recently seen. Never repeats the last item if another exists, and
   * a word of the last REST_ITEMS items waits, in every game, while anything else fits (a re-queued miss may come back).
   * After READING_RUN reading items in a row only a typed one may come, while one fits, whatever the order says; after
   * TYPING_RUN typed ones only a reading one.
   */
  function nextItem(pool) {
    if (!Array.isArray(pool) || pool.length === 0) return null;
    const date = today();
    const advance = levelSignal() === 'up';
    const pick = (cands, reason) => (cands.length ? { item: cands[0], reason, advance } : null);
    const notLast = pool.length > 1 ? pool.filter((x) => x.id !== state.lastId) : pool;
    const stat = (x) => state.items[x.id];
    const rate = rolling();

    // time for the other kind (see above): days of reviews, the easy items and the places made long runs of one
    const typedLast = !!state.served.at(-1)?.typed;
    const otherKind = (x) => isTyped(x) !== typedLast;
    const fits = notLast.filter((x) => !wasRecent(x));
    const lately = state.served.slice(typedLast ? -TYPING_RUN : -READING_RUN);
    const change = lately.length === (typedLast ? TYPING_RUN : READING_RUN) && lately.every((v) => !!v.typed === typedLast) && fits.some(otherKind);

    // a miss waits for one more item when it would make two of a kind in a row: a missed word next to another typed one
    // took the place of a reading item, and only those move her level
    const backNow = (q, x) => otherKind(x) || (q.after < state.count && !change);
    const queue = state.requeue.filter((q) => q.date === date && q.after <= state.count);
    const queued = queue.map((q) => q.id);
    const fromQueue = notLast.filter((x) => queue.some((q) => q.id === x.id && backNow(q, x)));
    fromQueue.sort((a, b) => queued.indexOf(a.id) - queued.indexOf(b.id));
    const requeued = pick(fromQueue, 'requeue');
    if (requeued) return requeued;

    const rested = change ? fits.filter(otherKind) : fits;
    const cands = rested.length ? rested : notLast;
    // items that are equal by every rule come in her own order, another one each day: not the content files' order, which
    // has the same words in the same order for every game, and not her sister's
    const place = new Map(cands.map((x) => [x.id, createRng(`${state.seed}:${date}:${x.id}`)()]));
    const byOrder = (a, b) => place.get(a.id) - place.get(b.id);
    const byRecency = (a, b) => (stat(a)?.lastAt ?? -1) - (stat(b)?.lastAt ?? -1) || (b.stage ?? 0) - (a.stage ?? 0) || byOrder(a, b);
    // Planner 2026-12-13: new items come from the top of the pool (her own stage), not stage 0 first: a girl placed
    // at stage 3 must not wade through 200 stage-0..2 items. Within a stage, rotate games: the game she has seen
    // least comes next, never the same game twice in a row when another is available, and typing takes turns with
    // reading: only what she reads counts in the level window, so a run of typed items would hold her stage still.
    const lastGame = pool.find((x) => x.id === state.lastId)?.game;
    const lastTyped = isTyped(pool.find((x) => x.id === state.lastId));
    const seenOf = {};
    for (const x of pool) if (stat(x)) seenOf[x.game] = (seenOf[x.game] ?? 0) + 1;
    const fresh = cands.filter((x) => !stat(x)).sort((a, b) => (b.stage ?? 0) - (a.stage ?? 0)
      || (a.game === lastGame) - (b.game === lastGame)
      || (isTyped(a) === lastTyped) - (isTyped(b) === lastTyped)
      || (seenOf[a.game] ?? 0) - (seenOf[b.game] ?? 0)
      || byOrder(a, b));
    let choice = null;

    // never two confidence items in a row: the easy ones from lower stages do not count in the level window, so a run of
    // them would freeze the rate and keep her at a stage that is too hard
    if (state.recent.length >= 5 && rate < CONFIDENCE_BELOW && confidenceAt !== state.count - 1) {
      const known = rested.filter((x) => stat(x)?.ok > 0 || (x.pattern && isMastered(x.pattern)));
      // all of them just played (she knows only a few so far): a new one from an easier stage
      choice = pick(known.sort(byRecency), 'confidence') ?? pick(fresh.filter((x) => x.stage < state.stage && !wasRecent(x)), 'confidence');
      if (choice) confidenceAt = state.count;
    }
    if (!choice) {
      const due = cands.filter((x) => stat(x)?.due && stat(x).due <= date);
      // typing and reading take turns here too: days of reviews came back as twenty of one kind in a row
      due.sort((a, b) => (isTyped(a) === lastTyped) - (isTyped(b) === lastTyped)
        || (stat(a).due < stat(b).due ? -1 : stat(a).due > stat(b).due ? 1 : byRecency(a, b)));
      choice = pick(due, 'review');
    }
    const patRate = (p) => {
      const last = state.patterns[p]?.last ?? [];
      return last.length >= 2 ? last.filter(Boolean).length / last.length : null;
    };
    // a weak pattern comes in between other items, never two of a game in a row: all the rhymes share one pattern, and it
    // brought twenty of them one after the other
    const oneKind = cands.every((x) => isTyped(x) === lastTyped);
    const weak = () => {
      const w = cands.filter((x) => x.game !== lastGame && (oneKind || isTyped(x) !== lastTyped) && x.pattern && !isMastered(x.pattern) && patRate(x.pattern) !== null && patRate(x.pattern) < WEAK_BELOW);
      return w.sort((a, b) => patRate(a.pattern) - patRate(b.pattern) || byRecency(a, b));
    };
    // in the 75-80% zone, give new items before more weak-pattern work, to climb back into the 80-90% band
    const easing = rate !== null && rate < WEAK_BELOW;
    if (!choice && !easing) choice = pick(weak(), 'weak');
    if (!choice) choice = pick(fresh, 'new');
    if (!choice && easing) choice = pick(weak(), 'weak');
    if (!choice) choice = pick([...cands].sort(byRecency), 'practice');
    return choice;
  }

  /**
   * hintLadder(item, attempt) -> what to show after wrong try number `attempt` (BP-D). Pure; record() does the re-queue.
   * item: { kind, text?, graphemes?, tricky?, pattern? } (graphemes / tricky come from the content build).
   */
  function hintLadder(item, attempt) {
    if (!Number.isInteger(attempt) || attempt < 1) throw new RangeError('hintLadder: attempt is 1, 2 or 3');
    const glow = item?.tricky ?? item?.pattern ?? null;
    if (attempt === 1) {
      // meaning items first show the literal consequence of the wrong pick (goggles in the sea), then look again
      return { step: 1, action: 'look-again', say: "Hmm, let's look again", glow, consequence: item?.kind === 'meaning' };
    }
    if (attempt === 2) return { step: 2, action: 'sound-out', graphemes: item?.graphemes ?? null, say: null };
    return { step: 3, action: 'model', say: null, childRepeats: true, requeue: true };
  }

  return {
    record,
    nextItem,
    wasRecent,
    isMastered,
    levelSignal,
    advanceIfReady,
    /** [{ date, to }]: when she moved up (for the parent area). */
    levelUps: () => clone(state.levelUps ?? []),
    hintLadder,
    /** The Israel-local date the item is next due for review, or null (not seen yet, or graduated). */
    dueDate: (itemId) => state.items[itemId]?.due ?? null,
    /** Is the item due for review today, or to come back later this session after a miss? */
    isDue: (itemId) => {
      const date = today();
      const due = state.items[itemId]?.due;
      return (!!due && due <= date) || state.requeue.some((q) => q.id === itemId && q.date === date);
    },
    getStage: () => state.stage,
    /** Set by placement (T3.2) or when the UI acts on levelSignal(); clears the passage that caused a 'down'. */
    setStage(stage) {
      if (!Number.isInteger(stage) || stage < 0 || stage > maxStage) throw new RangeError(`setStage: 0..${maxStage}`);
      moveTo(stage);
      save();
    },
    raiseTo,
    wordsMastered,
    /** Her rate over the last 10 items of the level window (null before any). */
    rollingRate: rolling,
  };
}
