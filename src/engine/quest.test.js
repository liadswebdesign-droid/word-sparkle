import { describe, it, expect } from 'vitest';
import { createQuestRun, readRun, RUN_KEY, READING_STEPS, writeQuestList } from './quest.js';
import { createLearner } from './learner.js';
import { createHistory } from './history.js';
import { createStore, memoryBackend } from '../lib/store.js';
import { createLadder, ladderWrong, ladderResult } from '../games/ladder.js';
import * as realRewards from '../lib/rewards.js';
import { getSparkles } from '../lib/rewards.js';
import { GAMES } from '../games/index.js';
import content from '../gen/content.json';
import stagesData from '../../content/stages.json';

const stages = stagesData.stages;
const items = content.items;
const quest = (id) => items.find((it) => it.id === id);
const T0 = Date.parse('2026-12-14T09:00:00Z');

function girl(stage = 1) {
  const storage = createStore(memoryBackend()).profileStore('g1');
  createLearner({ storage, stages, now: () => T0 }).setStage(stage);
  return storage;
}
const firstTry = { correct: true, firstTry: true, hintsUsed: 0, tappedWords: 0, totalWords: 1 };

describe('quest content (zones 0-1 are full stories)', () => {
  for (const id of ['quest-z0-lanterns', 'quest-z0-the-map', 'quest-z1-bun-hut', 'quest-z1-pet-den']) {
    it(`${id}: opens with dialogue, mixes story and minigame steps, ends with a Muddler payoff`, () => {
      const q = quest(id);
      expect(q.steps.length).toBeGreaterThanOrEqual(6);
      expect(q.steps.length).toBeLessThanOrEqual(10);
      expect(q.steps[0]).toMatchObject({ type: 'dialogue' });
      const types = new Set(q.steps.map((s) => (typeof s === 'string' ? 'minigame' : s.type)));
      for (const t of ['minigame', 'read-sign', 'pick-object', 'magic-word']) {
        if (id !== 'quest-z0-lanterns' || t !== 'pick-object') expect(types.has(t)).toBe(true);
      }
      expect(q.payoff.speaker).toBe('muddler');
      for (const s of q.steps) {
        if (typeof s === 'string') expect(GAMES[quest(s)?.game]).toBeTruthy();
        else if (READING_STEPS.includes(s.type)) expect(s.stage).toBeLessThanOrEqual(q.zone);
      }
    });
  }
  it('zones 2-5 quests (item ids only) still resolve to playable steps', () => {
    for (const q of items.filter((it) => it.game === 'quest' && it.zone >= 2)) {
      const run = createQuestRun({ quest: q, items, storage: girl(5), stages, now: () => T0 });
      expect(run.current()).toMatchObject({ index: 0, type: 'minigame' });
      expect(GAMES[run.current().item.game]).toBeTruthy();
    }
  });
});

describe('quest runner', () => {
  it('plays the zone-1 bun hut quest start to finish, with a hint-ladder walk and a reload in the middle', () => {
    const storage = girl(1);
    const q = quest('quest-z1-bun-hut');
    // the real rewards module, watched: every reading step must reach onItemResult
    let itemCalls = 0;
    let paidSum = 0;
    const rewards = { ...realRewards, onItemResult: (s, e) => { itemCalls++; const r = realRewards.onItemResult(s, e); paidSum += r.sparkles; return r; } };
    let run = createQuestRun({ quest: q, items, storage, stages, now: () => T0, rewards });
    expect(run.progress()).toEqual({ done: 0, total: q.steps.length });
    const reading = [];
    let walked = null;
    let res;
    for (let n = 0; n < q.steps.length; n++) {
      if (n === 4) {
        // simulated reload: a brand-new runner over the same storage resumes at the first unfinished step
        run = createQuestRun({ quest: q, items, storage, stages, now: () => T0, rewards });
        expect(run.current().index).toBe(4);
        expect(readRun(storage, q.id).step).toBe(4);
        const row = storage.get('quests').find((r) => r.id === q.id);
        expect(row).toEqual({ id: q.id, title: q.title, done: 4, total: q.steps.length });
      }
      const c = run.current();
      expect(c.index).toBe(n);
      if (c.type === 'dialogue') {
        res = run.answer();
        expect(res.evt).toBeNull();
        continue;
      }
      reading.push(c.item.id);
      if (c.type === 'magic-word') {
        // three wrong spells: the same 3-step ladder as Play (look again, sound it out, the companion models it)
        let l = createLadder();
        for (const step of [1, 2, 3]) {
          l = ladderWrong(l);
          expect(l.step).toBe(step);
          const h = run.hint(c.item, step);
          expect(h.step).toBe(step);
          if (step === 1) expect(h.glow).toBe(c.item.tricky);
          if (step === 2) expect(h.graphemes).toEqual(['h', 'o', 't']);
        }
        const result = ladderResult(l, { totalWords: 1 });
        expect(result).toMatchObject({ correct: false, firstTry: false, hintsUsed: 3 });
        res = run.answer(result);
        expect(res.evt).toMatchObject({ itemId: 'quest-z1-bun-hut#hot', correct: false, firstTry: false, hintsUsed: 3 });
        expect(res.paid).toBe(0);
        walked = c.item.id;
        continue;
      }
      res = run.answer(firstTry);
      expect(res.evt.itemId).toBe(c.item.id);
      expect(res.evt.firstTry).toBe(true);
      if (n < q.steps.length - 1) expect(res.done).toBe(false);
    }
    expect(walked).toBe('quest-z1-bun-hut#hot');
    expect(res.done).toBe(true);
    expect(res.reward).toMatchObject({ sparkles: q.reward, firstTime: true });
    expect('gift' in res.reward).toBe(true);
    expect(run.current()).toBeNull();
    expect(run.progress()).toEqual({ done: q.steps.length, total: q.steps.length });

    // every reading step went through the learner and the daily record
    const learner = storage.get('learner');
    for (const id of reading) expect(learner.items[id].seen).toBe(1);
    expect(learner.requeue.map((r) => r.id)).toContain('quest-z1-bun-hut#hot'); // modelled: comes back, as in Play
    const h = createHistory({ storage, now: () => T0 });
    const rec = h.day(h.dates().at(-1));
    expect(rec.items).toBe(reading.length);
    expect(rec.firstTry).toBe(reading.length - 1);
    // rewards saw every reading result; her balance is what it paid for them plus the quest reward
    expect(itemCalls).toBe(reading.length);
    expect(getSparkles(storage)).toBe(paidSum + q.reward);
    expect(storage.get('quests').find((r) => r.id === q.id)).toMatchObject({ done: q.steps.length });
    expect(readRun(storage, q.id)).toMatchObject({ finished: true, completions: 1 });
  });

  it('onQuestDone pays once: answering a finished run does nothing, a replay finish pays no quest reward', () => {
    const storage = girl(1);
    const q = quest('quest-z0-lanterns');
    const finish = (run) => {
      let r;
      while (run.current()) r = run.answer(run.current().type === 'dialogue' ? undefined : firstTry);
      return r;
    };
    const calls = [];
    const rewards = {
      onItemResult: () => ({ sparkles: 0 }),
      onQuestDone: (s, qq) => {
        calls.push(qq.id);
        const done = s.get('quests-done', []);
        if (done.includes(qq.id)) return { sparkles: 0, gift: null, firstTime: false };
        s.set('quests-done', [...done, qq.id]);
        return { sparkles: 3, gift: { kind: 'outfit', id: 'x' }, firstTime: true };
      },
    };
    const run = createQuestRun({ quest: q, items, storage, stages, now: () => T0, rewards });
    expect(finish(run).reward).toEqual({ sparkles: 3, gift: { kind: 'outfit', id: 'x' }, firstTime: true });
    expect(run.answer(firstTry)).toMatchObject({ done: true, reward: null, evt: null });
    // a reload on the end screen: still complete, still nothing to pay
    const again = createQuestRun({ quest: q, items, storage, stages, now: () => T0, rewards });
    expect(again.isComplete()).toBe(true);
    expect(again.lastReward()).toMatchObject({ sparkles: 3 });
    expect(calls).toEqual([q.id]);
    // she plays it again from the map: it stays finished on the phone, and the second finish pays no quest reward
    again.replay();
    expect(again.current().index).toBe(0);
    expect(again.isFinished()).toBe(true);
    expect(storage.get('quests').find((r) => r.id === q.id).done).toBe(q.steps.length);
    expect(finish(again).reward).toMatchObject({ sparkles: 0, firstTime: false });
    expect(calls).toEqual([q.id, q.id]);
    expect(readRun(storage, q.id).completions).toBe(2);
  });

  it('with the real rewards module the quest reward lands in her sparkles once', () => {
    const storage = girl(0);
    const q = quest('quest-z0-the-map');
    const noFirstTry = { correct: true, firstTry: false, hintsUsed: 1 };
    const play = () => {
      const run = createQuestRun({ quest: q, items, storage, stages, now: () => T0 });
      if (run.isComplete()) run.replay();
      while (run.current()) run.answer(run.current().type === 'dialogue' ? undefined : noFirstTry);
    };
    play();
    expect(getSparkles(storage)).toBe(q.reward);
    play();
    expect(getSparkles(storage)).toBe(q.reward);
  });

  it('a minigame step uses the same hint ladder as Play', () => {
    const storage = girl(1);
    const run = createQuestRun({ quest: quest('quest-z1-pet-den'), items, storage, stages, now: () => T0 });
    run.answer();
    const c = run.current();
    expect(c).toMatchObject({ type: 'minigame', item: { id: 'z1-rp-dog' } });
    const learner = createLearner({ storage, stages, now: () => T0 });
    for (const n of [1, 2, 3]) expect(run.hint(c.item, n)).toEqual(learner.hintLadder(c.item, n));
  });

  it('a corrupt saved run starts fresh; a step whose item vanished is skipped', () => {
    const storage = girl(1);
    storage.set(RUN_KEY('quest-z1-pet-den'), { v: 1, step: 'x' });
    const q = quest('quest-z1-pet-den');
    expect(createQuestRun({ quest: q, items, storage, stages }).current().index).toBe(0);
    const fewer = items.filter((it) => it.id !== 'z1-rp-dog');
    const run = createQuestRun({ quest: q, items: fewer, storage, stages });
    run.answer();
    expect(run.current().index).toBe(2);
  });

  it('writeQuestList lists open places only', () => {
    const storage = girl(0);
    const rows = writeQuestList(storage, items, 0);
    expect(rows.map((r) => r.id)).toEqual(['quest-z0-lanterns', 'quest-z0-the-map']);
    expect(storage.get('quests')).toEqual(rows);
  });
});
