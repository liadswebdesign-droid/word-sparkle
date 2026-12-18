// The quest runner (PLAN T4.1): plays one quest (content item, game 'quest') step by step. Pure apart from the
// injected storage (her profileStore); screens/Quest.jsx renders it.
//
//   const run = createQuestRun({ quest, items, storage, stages });
//   run.current()        -> { index, total, type, step, item, part, parts, world } | null when the run is complete
//                           type 'minigame' (item = the content item, played by its game), 'dialogue' (narrated, no
//                           reading), 'read-sign' | 'pick-object' | 'magic-word' (item = the step, shaped like an item),
//                           or a room step (ROOM_STEPS, docs/escape-quests.md "Quest formats"): a step made of parts
//                           ('explore' finds, 'recipe' lines, 'go' legs) has one reading decision per part (item =
//                           that part, part / parts = which one of how many); 'lock', 'use-item', 'follow-directions',
//                           'code', 'suspect' are one decision each (item = the step).
//                           world = { bag, found, placed, opened, used, fx, solved, room } at this point (see worldAt).
//   run.answer(result?)  -> records the current decision and moves on (to the next part of the step, or the next
//                           step). Reading steps take the game's onResult object
//                           { correct, firstTry, hintsUsed, tappedWords, totalWords }; dialogue takes nothing.
//                           Returns { evt, paid, done, reward, levelUp, partDone }: reward = rewards.onQuestDone()'s
//                           result on the last step; levelUp = learner.advanceIfReady() ({ from, to } or null);
//                           partDone = a part of a step was recorded and the step goes on.
//   run.progress()       -> { done, total } (steps finished in this run)
//   run.hint(item, n)    -> learner.hintLadder: the same 3-step ladder Play uses
//   run.replay()         -> start a finished quest again from the first step (nothing is lost: it stays finished)
//
// State lives in storage under `quest-run:<quest id>` = { v: 1, step, part, finished, completions, reward }, so a
// reload resumes at the first unfinished step (and, inside a step made of parts, at the first unfinished part). The
// bag and the room (what she found, what she put where, which locks are open, where she is) are not stored twice:
// worldAt() replays them from the content up to (step, part), so a reload, a replay and a content update all stay
// consistent. Every reading step goes learner.record -> history.onRecord ->
// rewards.onItemResult, exactly like a Play item, so mastery and the daily record count quest reading. After every
// change the phone's quest list (`quests` = [{ id, title, done, total }]) is rewritten (lib/places.js questRows).
import { createLearner } from './learner.js';
import { createHistory } from './history.js';
import * as defaultRewards from '../lib/rewards.js';
import { questRows } from '../lib/places.js';
import { itemWords } from '../lib/itemwords.js';

export const RUN_KEY = (id) => `quest-run:${id}`;
/** The escape-room kit (docs/escape-quests.md): reading is the way forward through a room. */
export const ESCAPE_STEPS = ['explore', 'lock', 'use-item', 'follow-directions', 'code'];
/** Every step played in a room or a place, escape kit included: treasure hunt / chase (go), detective (suspect), recipe. */
export const ROOM_STEPS = [...ESCAPE_STEPS, 'go', 'suspect', 'recipe'];
export const READING_STEPS = ['read-sign', 'pick-object', 'magic-word', ...ROOM_STEPS];
/** Steps made of parts, one reading decision each: explore finds, recipe lines, go legs. */
const PART_FIELD = { explore: 'finds', recipe: 'lines', go: 'legs' };
export const partsOf = (s) => (s && PART_FIELD[s.type] ? s[PART_FIELD[s.type]] ?? [] : null);
const fresh = () => ({ v: 1, step: 0, part: 0, finished: false, completions: 0, reward: null });

/** Her saved run of a quest (fresh if none). */
export function readRun(storage, questId) {
  const s = storage.get(RUN_KEY(questId), null);
  if (!(s && s.v === 1 && Number.isInteger(s.step))) return fresh();
  return { ...fresh(), ...s, part: Number.isInteger(s.part) && s.part >= 0 ? s.part : 0 };
}

/**
 * The world of a room quest after the first `step` steps, plus the first `part` parts of step `step`:
 *   bag    = thing ids she holds, in the order she got them (a find, an opened lock or code, a finished trick, recipe,
 *            hunt or case gives its `gives`; a use-item step takes its `thing` out of the bag again)
 *   found  = '<room>/<hotspot>' keys whose hidden thing she has taken (or whose cue she played)
 *   placed = { '<room>/<hotspot>': [thing ids put there by use-item steps] }
 *   opened = ids of the lock and code steps she has opened
 *   used   = '<room>/<hotspot>' keys of recipe things she put in the bowl (gone from the shelf, in the bowl)
 *   fx     = { '<room>/<hotspot>': effect } a show cue she played that stays on (a lamp she lit keeps glowing)
 *   solved = ids of the suspect steps she has solved
 *   room   = the room she is in (the last room step's room, a door's room behind it, the end of a hunt leg), or null
 * Pure: derived from the quest's content, so nothing about the room is stored apart from (step, part).
 */
export function worldAt(quest, step, part = 0) {
  const bag = [];
  const found = [];
  const placed = {};
  const opened = [];
  const used = [];
  const fx = {};
  const solved = [];
  let room = null;
  const give = (t) => t && !bag.includes(t) && bag.push(t);
  const steps = quest?.steps ?? [];
  for (let i = 0; i < Math.min(step + 1, steps.length); i++) {
    const s = steps[i];
    if (!s || typeof s !== 'object') continue;
    if (s.room && quest.rooms?.[s.room]) room = s.room; // she walks into a room step's room as it starts
    const parts = partsOf(s);
    if (parts) {
      const n = i < step ? parts.length : Math.min(part, parts.length);
      for (const p of parts.slice(0, n)) {
        if (s.type === 'explore') {
          give(p.gives);
          found.push(`${s.room}/${p.at}`);
          if (p.fx && LASTING_FX.includes(p.fx)) fx[`${s.room}/${p.at}`] = p.fx;
        } else if (s.type === 'recipe') used.push(`${s.room}/${p.at}`);
        else if (s.type === 'go') {
          const way = p.ways?.find((w) => w.id === p.answer);
          if (way?.to && quest.rooms?.[way.to]) room = way.to;
        }
      }
      if (n === parts.length && parts.length && (s.type === 'recipe' || s.type === 'go')) give(s.gives);
      continue;
    }
    if (i >= step) break; // a one-decision step changes the world only once it is done
    if (s.type === 'use-item') {
      const k = bag.indexOf(s.thing);
      if (k >= 0) bag.splice(k, 1);
      (placed[`${s.room}/${s.at}`] ??= []).push(s.thing);
    } else if (s.type === 'lock' || s.type === 'code') {
      opened.push(s.id);
      give(s.gives);
      if (s.type === 'lock' && quest.rooms?.[s.behind]) room = s.behind;
    } else if (s.type === 'suspect') {
      solved.push(s.id);
      give(s.gives);
    } else if (s.type === 'follow-directions') give(s.gives);
  }
  return { bag, found, placed, opened, used, fx, solved, room };
}

/** Show cues whose effect stays on after the cue (the lamp keeps glowing); the others play once. */
export const LASTING_FX = ['glow'];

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
      return item ? { index, total, type: 'minigame', step: s, item, world: worldAt(quest, index, 0) } : null;
    }
    const parts = partsOf(s);
    if (parts) {
      if (!parts.length) return null;
      const part = Math.min(state.part, parts.length - 1);
      return { index, total, type: s.type, step: s, item: parts[part], part, parts: parts.length, world: worldAt(quest, index, part) };
    }
    // every story step sees the world (a magic word in a room quest acts on what is in the room)
    return { index, total, type: s.type, step: s, item: s.type === 'dialogue' ? null : s, part: 0, parts: 1, world: worldAt(quest, index, 0) };
  }

  function current() {
    while (state.step < total) {
      const c = stepAt(state.step);
      if (c) return c;
      state.step++;
      state.part = 0;
    }
    return null;
  }

  function answer(result) {
    const c = current();
    if (!c) return { evt: null, paid: 0, done: true, reward: null, levelUp: null, partDone: false }; // nothing pays twice
    let evt = null;
    let paid = 0;
    let levelUp = null;
    if (c.type !== 'dialogue') {
      const r = result ?? {};
      evt = learner.record(c.item.id, {
        correct: !!r.correct, firstTry: !!r.firstTry, hintsUsed: r.hintsUsed | 0, typed: !!r.typed,
        tappedWords: r.tappedWords | 0, totalWords: r.totalWords | 0, kind: c.item.kind ?? 'real', pattern: c.item.pattern,
        stage: c.item.stage ?? quest.stage, // an easy story from a lower stage must not move her up (learner.record)
        words: itemWords(c.item),
      });
      paid = Number(rewards.onItemResult(storage, evt)?.sparkles) || 0;
      // between decisions: she may have earned the next stage (90%+ over 10 items; learner.js)
      levelUp = learner.advanceIfReady?.() ?? null;
      history.onRecord({ ...evt, stage: learner.getStage() });
    }
    if (c.parts > 1 && c.part < c.parts - 1) {
      // the next part of the same step (a find, a recipe line, a hunt leg): the step goes on
      state.part = c.part + 1;
      save();
      return { evt, paid, done: false, reward: null, levelUp, partDone: true };
    }
    state.step = c.index + 1;
    state.part = 0;
    let reward = null;
    const done = current() === null;
    if (done) {
      reward = rewards.onQuestDone(storage, quest) ?? { sparkles: 0, gift: null, firstTime: false };
      state = { ...state, step: total, finished: true, completions: state.completions + 1, reward };
    }
    save();
    return { evt, paid, done, reward, levelUp, partDone: false };
  }

  return {
    quest,
    learner,
    current,
    answer,
    progress: () => ({ done: Math.min(state.step, total), total }),
    /** The bag and the room right now (worldAt at her saved position). */
    world: () => worldAt(quest, state.step, state.part),
    isComplete: () => current() === null,
    /** Has she ever finished it (stays true through a replay). */
    isFinished: () => state.finished,
    /** What the last finish paid ({ sparkles, gift, firstTime }), for the end screen after a reload. */
    lastReward: () => state.reward,
    hint: (item, attempt) => learner.hintLadder(item, attempt),
    replay() {
      state = { ...state, step: 0, part: 0, reward: null };
      save();
    },
  };
}
