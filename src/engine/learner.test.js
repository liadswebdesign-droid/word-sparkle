import { describe, it, expect } from 'vitest';
import { createLearner, REVIEW_OFFSETS } from './learner.js';
import stagesJson from '../../content/stages.json';

const stages = stagesJson.stages;
const memStorage = () => {
  const m = new Map();
  return { get: (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), set: (k, v) => m.set(k, JSON.stringify(v)), m };
};
// noon in Israel on 2026-12-13, plus n days
const NOON = Date.UTC(2026, 11, 13, 10, 0);
const clock = () => {
  let t = NOON;
  return { now: () => t, day: (n) => (t = NOON + n * 86400000), add: (ms) => (t += ms) };
};
const ok = { correct: true, firstTry: true, hintsUsed: 0, kind: 'real', pattern: 'a_e' };
const miss = { correct: true, firstTry: false, hintsUsed: 1, kind: 'real', pattern: 'a_e' };

describe('mastery', () => {
  it('flags itemMastered on the one result that makes an item mastered (first-try success on its 2nd Israel day)', () => {
    const c = clock();
    const L = createLearner({ storage: memStorage(), stages, now: c.now });
    expect(L.record('cake', ok).itemMastered).toBe(false);
    expect(L.record('cake', ok).itemMastered).toBe(false); // same day again
    expect(L.record('cake', miss).itemMastered).toBe(false);
    c.day(1);
    expect(L.record('cake', miss).itemMastered).toBe(false); // a miss never masters
    expect(L.record('cake', ok).itemMastered).toBe(true);
    expect(L.record('cake', ok).itemMastered).toBe(false); // only once
    c.day(2);
    expect(L.record('cake', ok).itemMastered).toBe(false);
  });
  it('needs first-try success on two separate Israel days, not two on the same day', () => {
    const c = clock();
    const L = createLearner({ storage: memStorage(), stages, now: c.now });
    L.record('cake', ok);
    L.record('lake', ok);
    L.record('make', ok);
    expect(L.isMastered('a_e')).toBe(false);
    c.day(1);
    const evt = L.record('cake', ok);
    expect(L.isMastered('a_e')).toBe(true);
    expect(evt.newlyMastered).toEqual(['a_e']);
  });
  it('a success with a hint or after a wrong try does not count', () => {
    const c = clock();
    const L = createLearner({ storage: memStorage(), stages, now: c.now });
    L.record('cake', ok);
    c.day(1);
    L.record('cake', miss);
    L.record('cake', { ...ok, hintsUsed: 1 });
    expect(L.isMastered('a_e')).toBe(false);
    c.day(2);
    L.record('cake', ok);
    expect(L.isMastered('a_e')).toBe(true);
  });
  it('two days apart across Israel midnight count as two days even 2 hours apart', () => {
    let t = Date.UTC(2026, 11, 13, 21, 0); // 23:00 Israel
    const L = createLearner({ storage: memStorage(), stages, now: () => t });
    L.record('cake', ok);
    t += 2 * 3600000; // 01:00 Israel next day
    L.record('cake', ok);
    expect(L.isMastered('a_e')).toBe(true);
  });
  it('wordsMastered counts real and heart items, not nonsense', () => {
    const c = clock();
    const L = createLearner({ storage: memStorage(), stages, now: c.now });
    for (const d of [0, 1]) {
      c.day(d);
      L.record('cat', { ...ok, kind: 'real' });
      L.record('said', { ...ok, kind: 'heart' });
      L.record('blad', { ...ok, kind: 'nonsense' });
    }
    expect(L.wordsMastered()).toBe(2);
  });
});

describe('spaced review at +1, +3, +7 days', () => {
  it('is due on days 1, 3 and 7 after learning, then graduates', () => {
    expect(REVIEW_OFFSETS).toEqual([1, 3, 7]);
    const c = clock();
    const L = createLearner({ storage: memStorage(), stages, now: c.now });
    L.record('cake', ok);
    expect(L.dueDate('cake')).toBe('2026-12-14');
    L.record('cake', ok); // same day again: no change
    expect(L.dueDate('cake')).toBe('2026-12-14');
    c.day(1);
    L.record('cake', ok);
    expect(L.dueDate('cake')).toBe('2026-12-16');
    c.day(3);
    L.record('cake', ok);
    expect(L.dueDate('cake')).toBe('2026-12-20');
    c.day(7);
    L.record('cake', ok);
    expect(L.dueDate('cake')).toBeNull();
  });
  it('a miss restarts the ladder from that day', () => {
    const c = clock();
    const L = createLearner({ storage: memStorage(), stages, now: c.now });
    L.record('cake', ok);
    c.day(1);
    L.record('cake', miss);
    expect(L.dueDate('cake')).toBe('2026-12-15');
  });
  it('nextItem serves a due review before new items', () => {
    const c = clock();
    const L = createLearner({ storage: memStorage(), stages, now: c.now });
    L.record('cake', ok);
    L.record('lake', ok);
    c.day(1);
    const pick = L.nextItem([{ id: 'new1', kind: 'real' }, { id: 'cake', kind: 'real', pattern: 'a_e' }, { id: 'x', kind: 'real' }]);
    expect(pick).toMatchObject({ item: { id: 'cake' }, reason: 'review' });
  });
});

describe('level signal', () => {
  it("'down' when more than a third of the last passage's words were tapped", () => {
    const L = createLearner({ storage: memStorage(), stages, now: () => NOON });
    L.record('p1', { ...ok, tappedWords: 3, totalWords: 9 });
    expect(L.levelSignal()).toBe('stay'); // exactly a third
    L.record('p2', { ...ok, tappedWords: 4, totalWords: 9 });
    expect(L.levelSignal()).toBe('down');
    L.setStage(2);
    expect(L.levelSignal()).toBe('stay');
  });
  it("'up' and advance after 20 items at 90%+ first try", () => {
    const L = createLearner({ storage: memStorage(), stages, now: () => NOON });
    for (let i = 0; i < 19; i++) L.record('w' + i, ok);
    expect(L.levelSignal()).toBe('stay');
    L.record('w19', ok);
    expect(L.levelSignal()).toBe('up');
    expect(L.nextItem([{ id: 'a', kind: 'real' }]).advance).toBe(true);
  });
  it('prefers confidence items when the rolling rate drops under 75%', () => {
    const L = createLearner({ storage: memStorage(), stages, now: () => NOON });
    L.record('known', ok);
    for (let i = 0; i < 5; i++) L.record('hard' + i, { ...miss, correct: true, hintsUsed: 0 });
    const pick = L.nextItem([{ id: 'brandnew', kind: 'real' }, { id: 'known', kind: 'real' }]);
    expect(pick).toMatchObject({ item: { id: 'known' }, reason: 'confidence' });
  });
});

describe('advanceIfReady', () => {
  const run = (L, n, r = ok, stage) => { for (let i = 0; i < n; i++) L.record('w' + Math.random(), { ...r, stage }); };
  it('20 first-try items at her stage -> stage + 1, once, and logged', () => {
    const L = createLearner({ storage: memStorage(), stages, now: () => NOON });
    L.setStage(1);
    run(L, 19, ok, 1);
    expect(L.advanceIfReady()).toBeNull();
    run(L, 1, ok, 1);
    expect(L.advanceIfReady()).toEqual({ from: 1, to: 2 });
    expect(L.getStage()).toBe(2);
    expect(L.advanceIfReady()).toBeNull(); // window cleared: no second level-up
    expect(L.levelUps()).toEqual([{ date: '2026-12-13', to: 2 }]);
  });
  it('lower-stage reviews do not count toward the window', () => {
    const L = createLearner({ storage: memStorage(), stages, now: () => NOON });
    L.setStage(2);
    run(L, 15, ok, 1);
    run(L, 5, ok, 2);
    expect(L.advanceIfReady()).toBeNull();
    run(L, 15, ok, 2);
    expect(L.advanceIfReady()).toEqual({ from: 2, to: 3 });
  });
  it('two misses in 20 (90%) moves her up; three (85%) does not', () => {
    const play = (misses) => {
      const L = createLearner({ storage: memStorage(), stages, now: () => NOON });
      L.setStage(1);
      run(L, 20 - misses, ok, 1);
      run(L, misses, miss, 1);
      return L.advanceIfReady();
    };
    expect(play(2)).toEqual({ from: 1, to: 2 });
    expect(play(3)).toBeNull();
  });
  it('never past the last stage', () => {
    const L = createLearner({ storage: memStorage(), stages, now: () => NOON });
    L.setStage(stages.length - 1);
    run(L, 20, ok, stages.length - 1);
    expect(L.advanceIfReady()).toBeNull();
  });
});

describe('hint ladder (BP-D)', () => {
  const L = createLearner({ storage: memStorage(), stages, now: () => NOON });
  const item = { id: 'ship', kind: 'real', graphemes: ['sh', 'i', 'p'], tricky: 'sh' };
  it('1: look again with the tricky grapheme glowing', () => {
    expect(L.hintLadder(item, 1)).toEqual({ step: 1, action: 'look-again', say: "Hmm, let's look again", glow: 'sh', consequence: false });
    expect(L.hintLadder({ ...item, kind: 'meaning' }, 1).consequence).toBe(true);
  });
  it('2: letters light up one by one with their sounds', () => {
    expect(L.hintLadder(item, 2)).toEqual({ step: 2, action: 'sound-out', graphemes: ['sh', 'i', 'p'], say: null });
  });
  it('3: the companion reads it, the child repeats, the item is re-queued', () => {
    expect(L.hintLadder(item, 3)).toMatchObject({ step: 3, action: 'model', childRepeats: true, requeue: true });
    expect(() => L.hintLadder(item, 0)).toThrow(RangeError);
  });
  it('after hint 3 the item comes back later this session and is due next day', () => {
    const c = clock();
    const L2 = createLearner({ storage: memStorage(), stages, now: c.now });
    const pool = ['ship', 'a', 'b', 'c'].map((id) => ({ id, kind: 'real' }));
    L2.record('ship', { correct: true, firstTry: false, hintsUsed: 3, kind: 'real' });
    expect(L2.nextItem(pool).item.id).not.toBe('ship'); // not straight away
    L2.record('a', ok);
    L2.record('b', ok);
    expect(L2.nextItem(pool)).toMatchObject({ item: { id: 'ship' }, reason: 'requeue' });
    expect(L2.dueDate('ship')).toBe('2026-12-14');
  });
});

describe('storage', () => {
  it('state survives a new learner over the same storage', () => {
    const s = memStorage();
    const c = clock();
    createLearner({ storage: s, stages, now: c.now }).record('cake', ok);
    c.day(1);
    const L = createLearner({ storage: s, stages, now: c.now });
    L.record('cake', ok);
    expect(L.isMastered('a_e')).toBe(true);
    expect([...s.m.keys()]).toEqual(['learner']);
  });
  it('rejects a bad storage, kind or stage', () => {
    expect(() => createLearner({ storage: {}, stages })).toThrow(TypeError);
    const L = createLearner({ storage: memStorage(), stages });
    expect(() => L.record('x', { correct: true, kind: 'word' })).toThrow(/kind/);
    expect(() => L.setStage(12)).toThrow(RangeError);
  });
});
