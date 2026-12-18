import { describe, expect, it } from 'vitest';
import { createLearner } from '../engine/learner.js';
import { createHistory } from '../engine/history.js';
import { createStore, memoryBackend } from '../lib/store.js';
import { getSparkles } from '../lib/rewards.js';
import * as realRewards from '../lib/rewards.js';
import stagesData from '../../content/stages.json';
import { FIXTURE } from './fixture.js';
import { RUN_KEY, createAdventureRun, isFinished, isStarted, readRun } from './run.js';
import { shapeChapter } from './data.js';

const { words } = FIXTURE;
const chapter = shapeChapter(FIXTURE.chapters[0]);
const stages = stagesData.stages;
const T0 = Date.parse('2026-12-18T09:00:00Z');
const KEY = RUN_KEY(chapter.id);
const spots = chapter.scenes.flatMap((s) => s.spots);
const good = { correct: true, firstTry: true, hintsUsed: 0, tappedWords: 1, totalWords: 9, stage: 5 };

function girl(stage = 5) {
  const storage = createStore(memoryBackend()).profileStore('g1');
  createLearner({ storage, stages, now: () => T0 }).setStage(stage);
  return storage;
}
const open = (storage, rewards) => createAdventureRun({ chapter, storage, stages, words, now: () => T0, rewards });
const wordFor = (s) => (s.type === 'spell' ? s.ideas[5][0] : undefined);
const done = (run, s, more = {}) => run.finish(s.id, s.type === 'talk' ? {} : { word: wordFor(s), result: { ...good, typed: s.type === 'spell', ...more } });

describe('her place', () => {
  it('is saved after every spot; a new run of the screen stands there', () => {
    const storage = girl();
    expect(isStarted(storage)).toBe(false);
    open(storage);
    expect(isStarted(storage)).toBe(true);
    for (const [k, s] of spots.entries()) {
      done(open(storage), s); // every spot in an app that was closed and opened again
      expect(open(storage).place()).toMatchObject({ at: s.id, done: spots.slice(0, k + 1).map((x) => x.id) });
    }
    expect(open(storage).isComplete()).toBe(true);
    expect(isFinished(storage)).toBe(true);
  });
  it('keeps only words of the spell book', () => {
    const storage = girl();
    const run = open(storage);
    done(run, spots[0]);
    run.finish('w-river', { word: 'mysecret', result: good });
    expect(JSON.stringify(storage.get(KEY))).not.toContain('mysecret');
    expect(words[run.made()['w-river']] ?? words[open(storage).made()['w-river']]).toBeTruthy(); // and there is a bridge all the same
  });
  it('a spot out of turn or twice changes nothing', () => {
    const storage = girl();
    const run = open(storage);
    done(run, spots[0]);
    expect(run.finish('k-end').done).toBe(false);
    expect(run.place().at).toBe('w-start');
    done(run, spots[1]);
    const seen = createLearner({ storage, stages, now: () => T0 }).export?.() ?? storage.get('learner');
    run.finish('w-river', { word: 'raft', result: good });
    expect(createLearner({ storage, stages, now: () => T0 }).export?.() ?? storage.get('learner')).toEqual(seen);
    expect(run.made()['w-river']).toBe(wordFor(spots[1]));
  });
  it('a scene she walked into is remembered, but never one that is closed to her', () => {
    const storage = girl();
    const run = open(storage);
    for (const s of spots.slice(0, 4)) done(run, s);
    run.enter('cave');
    expect(open(storage).place().scene).toBe('cave');
    run.enter('castle');
    expect(open(storage).place().scene).toBe('cave');
  });
});

describe('old and broken saves', () => {
  const read = (v) => { const storage = girl(); storage.set(KEY, v); return readRun(storage, chapter, words); };
  it('anything that is not a run begins at the start', () => {
    for (const v of [null, 7, 'x', [], {}, { v: 2, spot: 'w-bear' }, { v: 1 }, { v: 1, spot: 'gone', scene: 9, made: null }]) {
      expect(read(v)).toMatchObject({ scene: 'woods', spot: null, made: {} });
    }
  });
  it('finished stays finished, whatever the rest looks like', () => {
    expect(read({ v: 1, spot: 'gone', finished: true }).finished).toBe(true);
  });
  it('a missing or old word becomes one that works, so she never stands at a river without a way over', () => {
    for (const made of [undefined, null, {}, { 'w-river': 'oldword', 'w-bear': 5 }, { 'w-river': 'constructor', 'w-bear': 'lamp' }]) {
      const r = read({ v: 1, scene: 'woods', spot: 'w-trees', made });
      expect(words[r.made['w-river']].does).toContain('cross');
      expect(words[r.made['w-bear']].does).toContain('eat');
    }
  });
  it('every broken save can be opened and played on', () => {
    for (const v of [{ v: 1, scene: 'sky', spot: 'w-start' }, { v: 1, scene: 'nowhere', spot: 'c-wall', made: { 'c-wall': 'cake' } }]) {
      const storage = girl();
      storage.set(KEY, v);
      const run = open(storage);
      const next = spots[run.place().done.length];
      expect(done(run, next)).toBeTruthy();
      expect(run.place().at).toBe(next.id);
    }
  });
});

describe('learner, history, rewards', () => {
  it('each spell and puzzle is recorded once under its own id, with its band and typed', () => {
    const storage = girl(8);
    const run = open(storage);
    const events = [];
    const real = run.learner.record;
    run.learner.record = (id, r) => { events.push([id, r]); return real(id, r); };
    for (const s of spots) done(run, s, { stage: 8 });
    expect(events.map(([id]) => id)).toEqual(spots.filter((s) => s.type !== 'talk').map((s) => `adv-1/${s.id}`));
    for (const [id, r] of events) {
      expect(r).toMatchObject({ stage: 8, kind: 'real', typed: spots.find((s) => `adv-1/${s.id}` === id).type === 'spell' });
    }
    const today = createHistory({ storage, now: () => T0 }).today?.() ?? storage.get('history:day:2026-12-18');
    expect(today.items).toBe(events.length);
  });
  it('a level-up earned at a spot comes back to be celebrated', () => {
    const storage = girl(5);
    const run = open(storage);
    run.learner.advanceIfReady = () => ({ from: 5, to: 6 });
    done(run, spots[0]);
    expect(done(run, spots[1]).levelUp).toEqual({ from: 5, to: 6 });
  });
  it('the end pays like a finished quest, once; a replay pays nothing more', () => {
    const storage = girl();
    const run = open(storage);
    const calls = [];
    const rewards = { ...realRewards, onQuestDone: (...a) => { calls.push(a[1]); return realRewards.onQuestDone(...a); } };
    const r = open(storage, rewards);
    let last;
    for (const s of spots) last = done(r, s);
    expect(last.done).toBe(true);
    expect(last.reward).toMatchObject({ sparkles: 4, firstTime: true });
    const paid = getSparkles(storage);
    expect(paid).toBeGreaterThanOrEqual(4);
    expect(r.finish('k-end').reward).toBe(null); // twice at the end
    r.replay();
    expect(r.place()).toMatchObject({ scene: 'woods', at: null });
    expect([r.isFinished(), r.plays()]).toEqual([true, 1]);
    for (const s of spots) last = done(r, s);
    expect(last.reward).toMatchObject({ sparkles: 0, firstTime: false });
    expect(calls).toHaveLength(2);
    expect(getSparkles(storage) - paid).toBeLessThanOrEqual(spots.length); // only words she mastered meanwhile
    expect(run.isFinished()).toBe(false); // (an older copy of the run does not matter)
  });
});
