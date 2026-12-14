// The quest runner (PLAN T4.1): plays one quest (content item, game 'quest') step by step. Pure apart from the
// injected storage (her profileStore); screens/Quest.jsx renders it.
//
//   const run = createQuestRun({ quest, items, storage, stages });
//   run.current()        -> { index, total, type, step, item } | null when the run is complete
//                           type 'minigame' (item = the content item, played by its game), 'dialogue' (narrated, no
//                           reading), 'read-sign' | 'pick-object' | 'magic-word' (item = the step, shaped like an item)
//   run.answer(result?)  -> records the current step and moves on. Reading steps take the game's onResult object
//                           { correct, firstTry, hintsUsed, tappedWords, totalWords }; dialogue takes nothing.
//                           Returns { evt, paid, done, reward }: reward = rewards.onQuestDone()'s result on the last step.
//   run.progress()       -> { done, total } (steps finished in this run)
//   run.hint(item, n)    -> learner.hintLadder: the same 3-step ladder Play uses
//   run.replay()         -> start a finished quest again from the first step (nothing is lost: it stays finished)
//
// State lives in storage under `quest-run:<quest id>` = { v: 1, step, finished, completions, reward }, so a reload
// resumes at the first unfinished step. Every reading step goes learner.record -> history.onRecord ->
// rewards.onItemResult, exactly like a Play item, so mastery and the daily record count quest reading. After every
// change the phone's quest list (`quests` = [{ id, title, done, total }]) is rewritten (lib/places.js questRows).
import { createLearner } from './learner.js';
import { createHistory } from './history.js';
import * as defaultRewards from '../lib/rewards.js';
import { questRows } from '../lib/places.js';

export const RUN_KEY = (id) => `quest-run:${id}`;
export const READING_STEPS = ['read-sign', 'pick-object', 'magic-word'];
const fresh = () => ({ v: 1, step: 0, finished: false, completions: 0, reward: null });

/** Her saved run of a quest (fresh if none). */
export function readRun(storage, questId) {
  const s = storage.get(RUN_KEY(questId), null);
  return s && s.v === 1 && Number.isInteger(s.step) ? { ...fresh(), ...s } : fresh();
}

/** Every quest's saved run, keyed by quest id (for the map and the phone). */
export function readRuns(storage, quests) {
  return Object.fromEntries(quests.map((q) => [q.id, readRun(storage, q.id)]));
}

/** Rewrites the phone's `quests` list: the quests of every place open at her stage, with steps done. */
export function writeQuestList(storage, items, stage) {
  const quests = items.filter((it) => it.game === 'quest');
  const rows = questRows({ quests, stage, runs: readRuns(storage, quests) });
  storage.set('quests', rows);
  return rows;
}

/**
 * @param {object} o
 * @param {object} o.quest the quest content item (from src/gen/content.json: steps already resolved by the build)
 * @param {Array} o.items every content item (minigame steps are looked up here)
 * @param {{get(key, fallback?), set(key, value)}} o.storage her profileStore
 * @param {Array} o.stages content/stages.json stages
 * @param {() => number} [o.now]
 * @param {object} [o.rewards] lib/rewards.js (tests may pass their own)
 */
export function createQuestRun({ quest, items, storage, stages, now = Date.now, rewards = defaultRewards }) {
  if (!quest || quest.game !== 'quest' || !Array.isArray(quest.steps)) throw new TypeError('createQuestRun: quest must be a quest item');
  const learner = createLearner({ storage, stages, now });
  const history = createHistory({ storage, now });
  const byId = new Map(items.map((it) => [it.id, it]));
  const total = quest.steps.length;
  let state = readRun(storage, quest.id);
  if (state.step > total) state.step = total; // the quest got shorter in a content update

  const save = () => {
    storage.set(RUN_KEY(quest.id), state);
    writeQuestList(storage, items, learner.getStage());
  };

  function stepAt(index) {
    const s = quest.steps[index];
    if (typeof s === 'string') {
      const item = byId.get(s);
      // a missing item (content changed under a saved run) is skipped rather than blocking her quest
      return item ? { index, total, type: 'minigame', step: s, item } : null;
    }
    return { index, total, type: s.type, step: s, item: s.type === 'dialogue' ? null : s };
  }

  function current() {
    while (state.step < total) {
      const c = stepAt(state.step);
      if (c) return c;
      state.step++;
    }
    return null;
  }

  function answer(result) {
    const c = current();
    if (!c) return { evt: null, paid: 0, done: true, reward: null }; // already complete: nothing pays twice
    let evt = null;
    let paid = 0;
    if (c.type !== 'dialogue') {
      const r = result ?? {};
      evt = learner.record(c.item.id, {
        correct: !!r.correct, firstTry: !!r.firstTry, hintsUsed: r.hintsUsed | 0,
        tappedWords: r.tappedWords | 0, totalWords: r.totalWords | 0, kind: c.item.kind ?? 'real', pattern: c.item.pattern,
      });
      history.onRecord(evt);
      paid = Number(rewards.onItemResult(storage, evt)?.sparkles) || 0;
    }
    state.step = c.index + 1;
    let reward = null;
    const done = current() === null;
    if (done) {
      reward = rewards.onQuestDone(storage, quest) ?? { sparkles: 0, gift: null, firstTime: false };
      state = { ...state, step: total, finished: true, completions: state.completions + 1, reward };
    }
    save();
    return { evt, paid, done, reward };
  }

  return {
    quest,
    learner,
    current,
    answer,
    progress: () => ({ done: Math.min(state.step, total), total }),
    isComplete: () => current() === null,
    /** Has she ever finished it (stays true through a replay). */
    isFinished: () => state.finished,
    /** What the last finish paid ({ sparkles, gift, firstTime }), for the end screen after a reload. */
    lastReward: () => state.reward,
    hint: (item, attempt) => learner.hintLadder(item, attempt),
    replay() {
      state = { ...state, step: 0, reward: null };
      save();
    },
  };
}
