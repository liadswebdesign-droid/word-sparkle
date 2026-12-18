import { describe, it, expect } from 'vitest';
import { createQuestRun, readRun, RUN_KEY, READING_STEPS, ROOM_STEPS, writeQuestList, worldAt, partsOf } from './quest.js';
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

const FORMATS = ['show', 'hunt', 'escape', 'detective', 'errand', 'recipe'];
const questsInOrder = items.filter((it) => it.game === 'quest');
/** The reading decisions a quest holds: one per reading step, one per part of a step made of parts. */
const decisionsOf = (q) => q.steps.reduce((n, s) => n + (typeof s === 'string' ? 1 : s.type === 'dialogue' ? 0 : (partsOf(s)?.length || 1)), 0);

describe('quest content (every quest is a full story, docs/escape-quests.md "Quest formats")', () => {
  it('six formats: every one at least once, never two alike in a row', () => {
    const formats = questsInOrder.map((q) => q.format);
    for (const f of FORMATS) expect(formats).toContain(f);
    formats.forEach((f, i) => { if (i) expect(f).not.toBe(formats[i - 1]); });
  });
  for (const q of questsInOrder) {
    it(`${q.id} (${q.format}): opens with dialogue, plays in rooms with 1-2 minigames, ends with a Muddler payoff`, () => {
      expect(FORMATS).toContain(q.format);
      expect(q.steps.length).toBeGreaterThanOrEqual(6);
      expect(q.steps.length).toBeLessThanOrEqual(10);
      expect(q.steps[0]).toMatchObject({ type: 'dialogue' });
      const types = q.steps.map((s) => (typeof s === 'string' ? 'minigame' : s.type));
      const games = types.filter((t) => t === 'minigame').length;
      expect(games).toBeGreaterThanOrEqual(1);
      expect(games).toBeLessThanOrEqual(2);
      expect(types.some((t) => ROOM_STEPS.includes(t))).toBe(true);
      expect(decisionsOf(q)).toBeGreaterThanOrEqual(6);
      expect(decisionsOf(q)).toBeLessThanOrEqual(11);
      expect(q.payoff.speaker).toBe('muddler');
      for (const s of q.steps) {
        if (typeof s === 'string') expect(GAMES[quest(s)?.game]).toBeTruthy();
        else if (READING_STEPS.includes(s.type)) expect(s.stage).toBeLessThanOrEqual(q.zone);
        for (const p of partsOf(s) ?? []) expect(p.stage).toBeLessThanOrEqual(q.zone);
      }
      // the format shows in the steps
      const need = { show: ['explore'], hunt: ['go'], escape: ['lock', 'code'], detective: ['suspect'], errand: ['explore', 'use-item'], recipe: ['recipe'] }[q.format];
      for (const t of need) expect(types).toContain(t);
      if (q.format === 'show') expect(q.steps.some((s) => s.finds?.some((f) => f.fx))).toBe(true);
    });
  }
});

describe('quest runner', () => {
  it('plays the zone-1 pet den quest start to finish, with a hint-ladder walk and a reload in the middle', () => {
    const storage = girl(1);
    const q = quest('quest-z1-pet-den');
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
          if (step === 2) expect(h.graphemes).toEqual(['b', 'i', 'g']);
        }
        const result = ladderResult(l, { totalWords: 1 });
        expect(result).toMatchObject({ correct: false, firstTry: false, hintsUsed: 3 });
        res = run.answer(result);
        expect(res.evt).toMatchObject({ itemId: 'quest-z1-pet-den#big', correct: false, firstTry: false, hintsUsed: 3 });
        expect(res.paid).toBe(0);
        walked = c.item.id;
        continue;
      }
      res = run.answer(firstTry);
      expect(res.evt.itemId).toBe(c.item.id);
      expect(res.evt.firstTry).toBe(true);
      if (n < q.steps.length - 1) expect(res.done).toBe(false);
    }
    expect(walked).toBe('quest-z1-pet-den#big');
    expect(res.done).toBe(true);
    expect(res.reward).toMatchObject({ sparkles: q.reward, firstTime: true });
    expect('gift' in res.reward).toBe(true);
    expect(run.current()).toBeNull();
    expect(run.progress()).toEqual({ done: q.steps.length, total: q.steps.length });

    // every reading step went through the learner and the daily record
    const learner = storage.get('learner');
    for (const id of reading) expect(learner.items[id].seen).toBe(1);
    expect(learner.requeue.map((r) => r.id)).toContain('quest-z1-pet-den#big'); // modelled: comes back, as in Play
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
    run.answer(firstTry); // the clue in the den
    const c = run.current();
    expect(c).toMatchObject({ type: 'minigame', item: { id: 'z1-rd-cat' } });
    const learner = createLearner({ storage, stages, now: () => T0 });
    for (const n of [1, 2, 3]) expect(run.hint(c.item, n)).toEqual(learner.hintLadder(c.item, n));
  });

  it('a corrupt saved run starts fresh; a step whose item vanished is skipped', () => {
    const storage = girl(1);
    storage.set(RUN_KEY('quest-z1-pet-den'), { v: 1, step: 'x' });
    const q = quest('quest-z1-pet-den');
    expect(createQuestRun({ quest: q, items, storage, stages }).current().index).toBe(0);
    const fewer = items.filter((it) => it.id !== 'z1-rd-cat');
    const run = createQuestRun({ quest: q, items: fewer, storage, stages });
    run.answer();
    run.answer(firstTry);
    expect(run.current().index).toBe(3);
  });

  it('writeQuestList lists open places only', () => {
    const storage = girl(0);
    const rows = writeQuestList(storage, items, 0);
    expect(rows.map((r) => r.id)).toEqual(['quest-z0-lanterns', 'quest-z0-the-map']);
    expect(storage.get('quests')).toEqual(rows);
  });

  it('a corrupt part starts the room from its first find', () => {
    const storage = girl(1);
    storage.set(RUN_KEY('quest-z1-bun-hut'), { v: 1, step: 2, part: 'x' });
    expect(createQuestRun({ quest: quest('quest-z1-bun-hut'), items, storage, stages }).current()).toMatchObject({ index: 2, part: 0 });
  });
});

describe('escape steps (docs/escape-quests.md): the bun hut', () => {
  const q = quest('quest-z1-bun-hut');
  const types = q.steps.map((s) => (typeof s === 'string' ? 'minigame' : s.type));

  it('is an escape quest: door, room, a spelling game, use, spell, trick, code, password door', () => {
    expect(q.format).toBe('escape');
    expect(types).toEqual(['dialogue', 'lock', 'explore', 'minigame', 'use-item', 'use-item', 'magic-word', 'follow-directions', 'code', 'lock']);
  });

  it('worldAt replays the bag and the room from the content', () => {
    expect(worldAt(q, 0)).toEqual({ bag: [], found: [], placed: {}, opened: [], used: [], fx: {}, solved: [], room: null });
    expect(worldAt(q, 2, 0)).toMatchObject({ bag: [], opened: ['quest-z1-bun-hut#door'], room: 'bakery' });
    expect(worldAt(q, 2, 1)).toMatchObject({ bag: ['buns'], found: ['bakery/pot'] });
    expect(worldAt(q, 3)).toMatchObject({ bag: ['buns', 'hat'], found: ['bakery/pot', 'bakery/box'], room: 'bakery' });
    expect(worldAt(q, 6)).toMatchObject({ bag: [], placed: { 'bakery/cat': ['hat'], 'bakery/pan': ['buns'] } });
    expect(worldAt(q, 8).bag).toEqual(['note']);
    expect(worldAt(q, 9)).toMatchObject({ bag: ['note', 'jam'], opened: ['quest-z1-bun-hut#door', 'quest-z1-bun-hut#chest'] });
  });

  it('plays start to finish: one record per decision (each find too), a reload mid-room, the ladder on a find', () => {
    const storage = girl(1);
    let itemCalls = 0;
    const rewards = { ...realRewards, onItemResult: (s, e) => { itemCalls++; return realRewards.onItemResult(s, e); } };
    const make = () => createQuestRun({ quest: q, items, storage, stages, now: () => T0, rewards });
    let run = make();
    const decisions = [];
    let res;
    let reloaded = false;
    let guard = 0;
    while (run.current() && guard++ < 40) {
      const c = run.current();
      if (c.type === 'dialogue') {
        run.answer();
        continue;
      }
      expect(c.world).toEqual(run.world());
      if (c.type === 'explore') {
        expect(c.parts).toBe(2);
        expect(c.item.id).toBe(`quest-z1-bun-hut#room.${['buns', 'hat'][c.part]}`);
        expect(c.item.words.length).toBeGreaterThan(1);
        if (c.part === 1 && !reloaded) {
          // a reload in the middle of the room: the same find, the buns already in her bag
          reloaded = true;
          run = make();
          expect(run.current()).toMatchObject({ index: c.index, part: 1, world: { bag: ['buns'], found: ['bakery/pot'] } });
          expect(readRun(storage, q.id)).toMatchObject({ step: c.index, part: 1 });
          // two wrong taps: look again, then sound it out (the find's clue is a sentence; its focus word is sounded)
          let l = createLadder();
          l = ladderWrong(ladderWrong(l));
          expect(run.hint(c.item, 1).step).toBe(1);
          decisions.push(c.item.id);
          res = run.answer(ladderResult(l, { totalWords: c.item.words.length }));
          expect(res).toMatchObject({ partDone: false, done: false, levelUp: null });
          expect(res.evt).toMatchObject({ itemId: c.item.id, correct: true, firstTry: false, hintsUsed: 2 });
          continue;
        }
      }
      if (c.type === 'use-item') expect(c.world.bag).toContain(c.step.thing);
      decisions.push(c.item.id);
      res = run.answer(firstTry);
      expect(res.evt.itemId).toBe(c.item.id);
      expect('levelUp' in res).toBe(true);
      if (c.type === 'explore' && c.part === 0) {
        expect(res.partDone).toBe(true);
        expect(run.current()).toMatchObject({ index: c.index, part: 1 }); // the room goes on
        expect(run.progress().done).toBe(c.index); // the pip fills only when the room is done
      }
    }
    expect(reloaded).toBe(true);
    expect(res.done).toBe(true);
    expect(res.reward).toMatchObject({ sparkles: q.reward, firstTime: true });
    // dialogue is not a decision; every other step is one, and the room is one per find
    expect(decisions.length).toBe(10);
    expect(new Set(decisions).size).toBe(10);
    expect(itemCalls).toBe(10);
    const learner = storage.get('learner');
    for (const id of decisions) expect(learner.items[id].seen).toBe(1);
    const h = createHistory({ storage, now: () => T0 });
    expect(h.day(h.dates().at(-1)).items).toBe(10);
    // replay: the room and the bag start over, and it stays finished
    run.replay();
    expect(readRun(storage, q.id)).toMatchObject({ step: 0, part: 0, finished: true });
    expect(run.world()).toEqual(worldAt(q, 0));
  });

  it('surfaces a level-up between decisions', () => {
    const storage = girl(1);
    // 9 items at stage 1 already, one of them missed: the next first-try decision makes 9 of 10
    const learner = createLearner({ storage, stages, now: () => T0 });
    const pool = items.filter((it) => it.zone === 1 && it.game === 'read-pick').slice(0, 9);
    for (const it of pool) learner.record(it.id, { ...firstTry, firstTry: it !== pool[0], kind: 'real' });
    const run = createQuestRun({ quest: q, items, storage, stages, now: () => T0 });
    run.answer(); // dialogue
    const res = run.answer(firstTry);
    if (typeof learner.advanceIfReady === 'function') expect(res.levelUp).toEqual({ from: 1, to: 2 });
    else expect(res.levelUp).toBeNull();
  });
});

describe('room steps: go, suspect, recipe (docs/escape-quests.md "Quest formats")', () => {
  /** Plays a quest to the end; `onStep(c, run)` may answer itself (return a result) or return undefined for firstTry. */
  function playThrough(q, storage, { reloadAt = null, rewards } = {}) {
    const make = () => createQuestRun({ quest: q, items, storage, stages, now: () => T0, ...(rewards ? { rewards } : {}) });
    let run = make();
    const decisions = [];
    let reloaded = false;
    let res = null;
    let guard = 0;
    while (run.current() && guard++ < 60) {
      const c = run.current();
      if (c.type === 'dialogue') {
        run.answer();
        continue;
      }
      if (reloadAt && !reloaded && reloadAt(c)) {
        reloaded = true;
        run = make();
        expect(run.current()).toMatchObject({ index: c.index, part: c.part });
        expect(run.current().world).toEqual(c.world);
      }
      decisions.push(c.item.id);
      res = run.answer(firstTry);
      expect(res.evt.itemId).toBe(c.item.id);
      expect('levelUp' in res).toBe(true);
    }
    return { run, decisions, reloaded, res };
  }

  it('every quest plays start to finish: one learner record, one history entry and one reward call per decision', () => {
    for (const q of questsInOrder) {
      const storage = girl(Math.max(q.zone, 0));
      let itemCalls = 0;
      const rewards = { ...realRewards, onItemResult: (s, e) => { itemCalls++; return realRewards.onItemResult(s, e); } };
      // a reload in the middle of the first step made of parts, at its second part
      const { decisions, res, reloaded } = playThrough(q, storage, { rewards, reloadAt: (c) => c.part === 1 });
      expect(res.done).toBe(true);
      expect(decisions.length).toBe(decisionsOf(q));
      expect(new Set(decisions).size).toBe(decisions.length);
      expect(itemCalls).toBe(decisions.length);
      const learner = storage.get('learner');
      for (const id of decisions) expect(learner.items[id].seen).toBe(1);
      const h = createHistory({ storage, now: () => T0 });
      expect(h.day(h.dates().at(-1)).items).toBe(decisions.length);
      if (q.steps.some((s) => (partsOf(s)?.length ?? 0) > 1)) expect(reloaded).toBe(true);
    }
  });

  it('go: each leg is a decision; the right way moves her into the room it leads to, and a reload keeps her there', () => {
    const q = quest('quest-z0-the-map');
    const go = q.steps.findIndex((s) => s.type === 'go');
    expect(q.steps[go].legs[0]).toMatchObject({ id: 'quest-z0-the-map#to-kitchen.pan-door', stage: 0 });
    expect(worldAt(q, go).room).toBe('tower');
    expect(worldAt(q, go + 1).room).toBe('kitchen');
    // the way's `to` alone moves her (a step after it that names no room keeps her there)
    const bare = { rooms: { hall: { art: 'x', hotspots: [] } }, steps: [
      { type: 'go', id: 'g', legs: [{ id: 'g.a', answer: 'door', ways: [{ id: 'door', to: 'hall' }, { id: 'wall' }] }] },
      { type: 'dialogue' }] };
    expect(worldAt(bare, 0).room).toBe(null);
    expect(worldAt(bare, 1).room).toBe('hall');
    const storage = girl(0);
    playThrough(q, storage, { reloadAt: (c) => c.index === go + 1 }); // reload as the kitchen step starts
    // the chase: three legs, a reload on the second leg resumes at it; the last way leads to the park
    const k = quest('quest-z4-kites');
    const chase = k.steps.findIndex((s) => s.type === 'go');
    expect(k.steps[chase].chase).toBe(true);
    expect(worldAt(k, chase, 2).room).toBe(null);
    const s2 = girl(4);
    const { decisions } = playThrough(k, s2, { reloadAt: (c) => c.index === chase && c.part === 1 });
    expect(decisions.filter((d) => d.startsWith('quest-z4-kites#chase.'))).toEqual(['quest-z4-kites#chase.slope', 'quest-z4-kites#chase.lake', 'quest-z4-kites#chase.cave']);
  });

  it('suspect: one decision; solving it gives the missing thing, which the next step uses', () => {
    const q = quest('quest-z1-pet-den');
    const i = q.steps.findIndex((s) => s.type === 'suspect');
    expect(q.steps[i]).toMatchObject({ id: 'quest-z1-pet-den#who', kind: 'real', stage: 1, answer: 'pig' });
    expect(worldAt(q, i)).toMatchObject({ bag: ['prints'], solved: [] });
    expect(worldAt(q, i + 1)).toMatchObject({ bag: ['prints', 'cap'], solved: ['quest-z1-pet-den#who'] });
    const storage = girl(1);
    const run = createQuestRun({ quest: q, items, storage, stages, now: () => T0 });
    while (run.current().index < i) run.answer(run.current().type === 'dialogue' ? undefined : firstTry);
    // two wrong suspects, then right: the ladder result is what gets recorded
    const l = ladderWrong(ladderWrong(createLadder()));
    const res = run.answer(ladderResult(l, { totalWords: run.current().item.words.length }));
    expect(res.evt).toMatchObject({ itemId: 'quest-z1-pet-den#who', correct: true, firstTry: false, hintsUsed: 2 });
    expect(storage.get('learner').items['quest-z1-pet-den#who'].seen).toBe(1);
    expect(run.world().bag).toContain('cap');
  });

  it('recipe: one decision per line, in order; each line\'s thing goes into the bowl, and the last line gives what it made', () => {
    const q = quest('quest-z4-cake');
    const i = q.steps.findIndex((s) => s.type === 'recipe');
    const r = q.steps[i];
    expect(r.lines.map((l) => l.id)).toEqual(['quest-z4-cake#mix.lime', 'quest-z4-cake#mix.grapes', 'quest-z4-cake#mix.spice']);
    expect(worldAt(q, i, 2).used).toEqual(['kitchen/lime', 'kitchen/grapes']);
    const last = q.steps.findIndex((s, k) => k > i && s.type === 'recipe');
    expect(worldAt(q, last).bag).toEqual([]);
    expect(worldAt(q, last + 1).bag).toEqual(['cake']);
    // a reload on the second line resumes there, with the lime already in the bowl
    const storage = girl(4);
    const { decisions, reloaded } = playThrough(q, storage, { reloadAt: (c) => c.index === i && c.part === 1 });
    expect(reloaded).toBe(true);
    expect(decisions.slice(0, 3)).toEqual(r.lines.map((l) => l.id));
  });

  it('a level-up mid-room comes back on the step result that earned it', () => {
    const storage = girl(1);
    const learner = createLearner({ storage, stages, now: () => T0 });
    const pool = items.filter((it) => it.zone === 1 && it.game === 'read-pick').slice(0, 9);
    for (const it of pool) learner.record(it.id, { ...firstTry, firstTry: it !== pool[0], kind: 'real' });
    const q = quest('quest-z1-pet-den');
    const run = createQuestRun({ quest: q, items, storage, stages, now: () => T0 });
    run.answer(); // dialogue
    const res = run.answer(firstTry); // the clue in the den (an explore find)
    if (typeof learner.advanceIfReady === 'function') expect(res.levelUp).toEqual({ from: 1, to: 2 });
    else expect(res.levelUp).toBeNull();
  });

  it('an easy story from a lower stage does not move her up', () => {
    const storage = girl(6);
    playThrough(quest('quest-z1-bun-hut'), storage);
    playThrough(quest('quest-z2-gift-stand'), storage);
    const L = createLearner({ storage, stages, now: () => T0 });
    expect(L.getStage()).toBe(6);
    expect(L.rollingRate()).toBeNull();
  });

  it('the typed mark of a minigame reaches the learner', () => {
    const storage = girl(1);
    const run = createQuestRun({ quest: quest('quest-z1-bun-hut'), items, storage, stages, now: () => T0 });
    while (run.current().type !== 'minigame') run.answer(firstTry);
    const before = storage.get('learner').recent.length;
    run.answer({ correct: false, firstTry: false, hintsUsed: 3, typed: true });
    expect(storage.get('learner').recent.length).toBe(before); // typed items stay out of the level window
  });
});
