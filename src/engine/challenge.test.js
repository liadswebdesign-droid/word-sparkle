import { describe, expect, it } from 'vitest';
import { challengeWaiting, createChallengeRun, itemPasses, pickStep, CHALLENGE_KEY, MAX_STEPS } from './challenge.js';
import { createLearner } from './learner.js';
import { createHistory } from './history.js';
import { createStore, memoryBackend } from '../lib/store.js';
import { isTyped } from '../lib/typed.js';
import content from '../gen/content.json';
import stagesJson from '../../content/stages.json';

const { stages } = stagesJson;
const { items } = content;
const NOON = Date.UTC(2026, 11, 18, 10);
const now = () => NOON;
const fakeTimer = () => {
  const t = { allowed: true, begun: 0, ended: 0 };
  return Object.assign(t, { canStartNewItem: () => t.allowed, beginItem: () => t.begun++, endItem: () => t.ended++ });
};
/** A girl at `stage` for whom the challenge is waiting. */
function girl(stage) {
  const storage = createStore(memoryBackend()).profileStore('a');
  createLearner({ storage, stages, now }).setStage(stage);
  storage.set(CHALLENGE_KEY, { v: 1, state: 'waiting' });
  return storage;
}
const runFor = (storage, timer = fakeTimer(), rng = () => 0.5) => createChallengeRun({ items, storage, stages, timer, now, rng });
const right = (it) => ({ correct: true, firstTry: true, hintsUsed: 0, tappedWords: 0, totalWords: 5, typed: isTyped(it) });
const second = (it) => ({ ...right(it), firstTry: false, hintsUsed: 1 });
const model = (it) => ({ ...right(it), correct: false, firstTry: false, hintsUsed: 3 });
/** Plays it out; result(item, n) -> the game's result, or undefined to walk away there. Returns the items played. */
function play(run, result) {
  const seen = [];
  for (let it = run.next(); it; it = run.next()) {
    const r = result(it, seen.length);
    if (!r) break;
    seen.push(it);
    run.finish(r);
  }
  run.leave();
  return seen;
}
const stageOf = (storage) => createLearner({ storage, stages, now }).getStage();

describe('the steps', () => {
  it('every stage has a full step of new items: 2 typed in two games, 2 read for meaning', () => {
    for (let stage = 1; stage < stages.length; stage++) {
      const step = pickStep({ items, stage });
      expect(step.map(isTyped), `stage ${stage}`).toEqual([true, false, true, false]);
      expect(new Set(step.map((it) => it.id)).size).toBe(4);
      expect(step.every((it) => it.stage === stage && !it.placement)).toBe(true);
      expect(step[0].game).not.toBe(step[2].game);
      const length = (it) => it.text.split(/\s+/).length;
      const picks = items.filter((it) => it.stage === stage && it.game === 'read-pick' && !it.placement);
      const passages = picks.filter((it) => it.questions);
      const pool = passages.length >= 2 ? passages : picks;
      expect(length(step[1])).toBe(Math.max(...pool.map(length)));
      expect(length(step[3])).toBeGreaterThan(2);
      if (passages.length >= 2) expect(step[1].questions && step[3].questions).toBeTruthy();
    }
  });

  it('takes items she has not seen, and seen ones only to fill a gap', () => {
    const first = pickStep({ items, stage: 5, rng: () => 0.5 });
    const stats = Object.fromEntries(first.map((it, i) => [it.id, { lastAt: i }]));
    const again = pickStep({ items, stage: 5, stats, rng: () => 0.5 });
    expect(again.length).toBe(4);
    expect(again.some((it) => stats[it.id])).toBe(false);
    const few = items.filter((it) => it.stage === 5 && (isTyped(it) || it.game === 'read-pick') && (stats[it.id] || it.id === again[0].id));
    expect(new Set(pickStep({ items: few, stage: 5, stats }).map((it) => it.id)).size).toBe(4);
    expect(pickStep({ items: few, stage: 5, stats })[0].id).toBe(again[0].id); // the one new item first
  });

  it('the two typed items are about two words', () => {
    const bank = [['a', 'hear-pick', 'frog'], ['b', 'scramble', 'frog'], ['c', 'riddle', 'a map']].map(([id, game, answer]) => ({ id, game, answer, stage: 1, kind: 'real' }));
    const order = [0.1, 0.2, 0.3];
    expect(pickStep({ items: bank, stage: 1, rng: () => order.shift() }).map((it) => it.id)).toEqual(['a', 'c']);
  });

  it('a typed item passes by the second try, a reading item on the first only', () => {
    const [typed, reading] = pickStep({ items, stage: 4 });
    expect([right, second, model].map((r) => itemPasses(typed, r(typed)))).toEqual([true, true, false]);
    expect([right, second, model].map((r) => itemPasses(reading, r(reading)))).toEqual([true, false, false]);
    expect(itemPasses(typed, { ...second(typed), hintsUsed: 2 })).toBe(false);
  });
});

describe('the walk', () => {
  it('a strong girl climbs five stages and stops at the cap', () => {
    const storage = girl(3);
    const seen = play(runFor(storage), right);
    expect(MAX_STEPS).toBe(5);
    expect(seen.map((it) => it.stage)).toEqual([4, 5, 6, 7, 8].flatMap((s) => [s, s, s, s]));
    expect(stageOf(storage)).toBe(8);
  });

  it('a step passes with 3 of 4, and only if both reading items are right', () => {
    const ends = (miss) => {
      const storage = girl(3);
      const seen = play(runFor(storage), (it, n) => (miss.includes(n) || n >= 4 ? model(it) : right(it)));
      return [stageOf(storage), seen.length];
    };
    expect(ends([])).toEqual([4, 8]);
    expect(ends([0])).toEqual([4, 8]); // one typed miss
    expect(ends([0, 2])).toEqual([3, 4]); // both typed
    expect(ends([1])).toEqual([3, 4]); // a reading miss alone, and the step is still played to its end
    expect(ends([3])).toEqual([3, 4]);
  });

  it('never lowers her, at any stage, however badly it goes, and leaves an empty level window', () => {
    for (let s = 0; s < stages.length; s++) {
      const storage = girl(s);
      createLearner({ storage, stages, now }).record('x', { correct: true, firstTry: false, kind: 'real' });
      expect(play(runFor(storage), model).length).toBe(4);
      expect(stageOf(storage)).toBe(s);
      expect(createLearner({ storage, stages, now }).rollingRate()).toBeNull();
    }
  });

  it('a girl near the top stops at the last stage; one at the top plays one step of it and stays', () => {
    const near = girl(9);
    expect(play(runFor(near), right).map((it) => it.stage)).toEqual([10, 10, 10, 10, 11, 11, 11, 11]);
    expect(stageOf(near)).toBe(11);
    const top = girl(11);
    expect(play(runFor(top), right).length).toBe(4);
    expect(stageOf(top)).toBe(11);
    expect(createLearner({ storage: top, stages, now }).levelUps()).toEqual([]);
  });

  it('left half way: the stage she reached is hers, the level window is empty, and it does not come back', () => {
    const storage = girl(3);
    createLearner({ storage, stages, now }).record('x', { correct: true, firstTry: true, kind: 'real' });
    play(runFor(storage), (it, n) => (n < 6 ? right(it) : null)); // one step and half of the next
    const L = createLearner({ storage, stages, now });
    expect(L.getStage()).toBe(4);
    expect(L.rollingRate()).toBeNull();
    expect(challengeWaiting(storage)).toBe(false);
  });

  it('its items count like practice (words, reviews, the day), and the day shows the stage she reached', () => {
    const storage = girl(3);
    const seen = play(runFor(storage), (it, n) => (n < 4 ? right(it) : model(it)));
    expect(seen.length).toBe(8);
    const L = createLearner({ storage, stages, now });
    for (const it of seen) expect(L.dueDate(it.id)).toBe('2026-12-19');
    expect(L.rollingRate()).toBeNull();
    expect(L.levelUps()).toEqual([{ date: '2026-12-18', to: 4 }]);
    expect(createHistory({ storage, now }).day('2026-12-18')).toMatchObject({ items: 8, firstTry: 4, stage: 4 });
  });
});

describe('the daily limit', () => {
  it('no new item starts past it; the last one stays open for the timer until she leaves the party', () => {
    const storage = girl(3);
    const timer = fakeTimer();
    const run = runFor(storage, timer);
    run.finish(right(run.next()));
    timer.allowed = false;
    expect(run.next()).toBeNull();
    expect([timer.begun, timer.ended]).toEqual([1, 0]); // Rest waits for the party
    run.leave();
    run.leave();
    expect(timer.ended).toBe(1);
  });
  it('time already up: nothing starts and the challenge waits for another day', () => {
    const storage = girl(3);
    const timer = Object.assign(fakeTimer(), { allowed: false });
    expect(runFor(storage, timer).next()).toBeNull();
    expect(timer.begun).toBe(0);
    expect(challengeWaiting(storage)).toBe(true);
  });
});

describe('who gets it, and how often', () => {
  it('the update offers it to every girl who has a stage, once; never to a new girl', () => {
    const s = createStore(memoryBackend());
    s.set('v', 2); // today's app
    createLearner({ storage: s.profileStore('a'), stages, now }).setStage(4);
    s.profileStore('b').set('sparkles', 3); // made a player, has not played the test yet
    s.migrate();
    const a = s.profileStore('a');
    const b = s.profileStore('b');
    expect([a, b, s.profileStore('new')].map(challengeWaiting)).toEqual([true, false, false]);
    createLearner({ storage: b, stages, now }).setStage(2); // the Muddler's test gives her a stage
    expect(challengeWaiting(b)).toBe(false);
    const run = runFor(a);
    expect(challengeWaiting(a)).toBe(true); // the opening page alone does not use it up
    const first = run.next();
    expect(run.next()).toBe(first); // the same item until it is answered
    expect(challengeWaiting(a)).toBe(false);
    s.migrate();
    expect(challengeWaiting(a)).toBe(false);
  });
});
