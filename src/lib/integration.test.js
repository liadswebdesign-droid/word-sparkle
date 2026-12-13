import { describe, expect, it } from 'vitest';
import { createTimer, israelDay } from '../engine/timer.js';
import { createHistory } from '../engine/history.js';
import { createLearner } from '../engine/learner.js';
import { createStore, memoryBackend, profileStore } from './store.js';
import { replyTo } from './messages.js';
import stagesJson from '../../content/stages.json';
import { PLACEMENT_KEY, resetPlacement } from '../screens/Placement.jsx';

const T0 = Date.UTC(2026, 11, 14, 8, 0, 0); // 10:00 Israel
const wire = (storage) => createTimer({
  limitMin: 30, storage,
  onActive: (ms, t) => createHistory({ storage, now: () => t }).addMinutes(ms / 60000),
});

describe('daily minutes reach the history', () => {
  it('the minutes the timer counts are the minutes in her record, across reloads, exactly once', () => {
    const storage = createStore(memoryBackend()).profileStore('a');
    let t = T0;
    let timer = wire(storage);
    timer.startSession(t);
    for (let i = 0; i < 120; i++) { t += 1000; if (i % 20 === 0) timer.activity(t); else timer.tick(t); }
    timer.endSession(t);
    const day = israelDay(T0);
    const h = createHistory({ storage });
    expect(h.day(day).minutes).toBe(2);
    // "reload": a new timer object over the same storage; a repeated tick at the same instant adds nothing
    timer = wire(storage);
    timer.startSession(t);
    timer.tick(t);
    for (let i = 0; i < 60; i++) { t += 1000; timer.tick(t); }
    timer.endSession(t);
    expect(h.day(day).minutes).toBe(3);
    expect(timer.minutesUsed(t)).toBeCloseTo(3, 5);
  });

  it('idle time and hidden time are not in the record either', () => {
    const storage = createStore(memoryBackend()).profileStore('a');
    const timer = wire(storage);
    timer.startSession(T0);
    timer.setVisible(false, T0 + 30000);
    timer.setVisible(true, T0 + 10 * 60000);
    timer.tick(T0 + 10 * 60000 + 5000);
    expect(createHistory({ storage }).day(israelDay(T0)).minutes).toBeCloseTo(0.5 + 5 / 60, 2);
  });
});

describe('phone replies carry the tapped words', () => {
  it('replyTo passes tappedWords and totalWords to the learner', () => {
    const storage = profileStore('phone-girl');
    const seen = [];
    const learner = { record: (id, r) => { seen.push(r); return { itemId: id, ...r, date: '2026-12-14' }; } };
    const msg = { id: 'm1', reply: { choices: ['yes', 'no'], answer: 'yes' }, pattern: 'x' };
    const res = replyTo('phone-girl', msg, 'yes', { learner, tappedWords: 2, totalWords: 7, history: { onRecord() {} } });
    expect(res.correct).toBe(true);
    expect(seen[0]).toMatchObject({ tappedWords: 2, totalWords: 7, correct: true });
    expect(storage.get('phone').replied.m1).toBe('yes');
  });
});

describe('redo the placement test', () => {
  it('forgets the placement result only; her stage, words and history stay', () => {
    const storage = profileStore('redo-girl');
    const learner = createLearner({ storage, stages: stagesJson.stages });
    learner.setStage(3);
    const evt = learner.record('x-1', { correct: true, firstTry: true, hintsUsed: 0, kind: 'real', pattern: 'short-a' });
    createHistory({ storage }).onRecord(evt);
    storage.set(PLACEMENT_KEY, { stage: 3 });
    const before = JSON.stringify(storage.get('learner'));
    expect(storage.get(PLACEMENT_KEY)).not.toBeNull();
    resetPlacement('redo-girl');
    expect(storage.get(PLACEMENT_KEY)).toBeNull();
    expect(createLearner({ storage, stages: stagesJson.stages }).getStage()).toBe(3);
    expect(createHistory({ storage }).dates().length).toBe(1);
    expect(JSON.stringify(storage.get('learner'))).toBe(before);
  });
});
