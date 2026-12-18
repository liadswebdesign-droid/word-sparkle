// Her saved run of an adventure chapter, and what a finished spot does: learner, history, rewards (the same way a quest
// step goes, engine/quest.js answer()).
//
//   const run = createAdventureRun({ chapter, storage, stages, words })
//   run.place()            -> { scene, done: [spot ids], at: spot id | null }: where she is and what is behind her
//   run.made()             -> { spot id: word } what she made (words of the spell book only)
//   run.enter(sceneId)     she walked into a later scene
//   run.finish(spotId, { result?, word? })  -> { paid, levelUp, done, reward }: a spot is finished (once)
//   run.isComplete()       every spot is done; run.replay() starts the chapter again (it stays finished)
//
// Saved under `adventure-run:<chapter id>` in her profile: { v: 1, scene, spot, made: { spotId: word }, finished, plays },
// where spot = the last finished one and plays = how often she began it again (the puzzles pick their variant by it). Nothing she typed is kept but the spell-book word it became.
import { createLearner } from '../engine/learner.js';
import { createHistory } from '../engine/history.js';
import * as defaultRewards from '../lib/rewards.js';

export const RUN_KEY = (id) => `adventure-run:${id}`;
export const CHAPTER_1 = 'adv-1';
const REWARD = 4; // sparkles for the first finish (a long quest pays 4)

/** Has she ever opened this chapter (the paper plane in her room waits until then), and has she finished it? */
export const isStarted = (storage, id = CHAPTER_1) => storage.get(RUN_KEY(id), null)?.v === 1;
export const isFinished = (storage, id = CHAPTER_1) => storage.get(RUN_KEY(id), null)?.finished === true;

const spotsOf = (chapter) => chapter.scenes.flatMap((s) => s.spots.map((p) => ({ ...p, scene: s.id })));

/** Any stored value -> a valid run: an unknown scene, spot or word is dropped, never a crash. */
export function readRun(storage, chapter, words) {
  const fresh = { v: 1, scene: chapter.scenes[0].id, spot: null, made: {}, finished: false, plays: 0 };
  const s = storage.get(RUN_KEY(chapter.id), null);
  if (!s || typeof s !== 'object' || s.v !== 1) return fresh;
  const finished = s.finished === true;
  const plays = Number.isInteger(s.plays) && s.plays > 0 ? s.plays : 0;
  const spots = spotsOf(chapter);
  const at = spots.findIndex((p) => p.id === s.spot);
  if (at < 0) return { ...fresh, finished, plays };
  const sceneNo = (id) => chapter.scenes.findIndex((x) => x.id === id);
  // she can stand in a later scene than her last spot's, when she walked on; never in one that is closed to her
  const open = at + 1 < spots.length ? sceneNo(spots[at + 1].scene) : sceneNo(spots[at].scene);
  const scene = Math.min(open, Math.max(sceneNo(s.scene), sceneNo(spots[at].scene)));
  const made = {};
  for (const p of spots.slice(0, at + 1)) {
    if (p.type !== 'spell') continue;
    const w = s.made?.[p.id];
    const works = (x) => typeof x === 'string' && Object.hasOwn(words, x) && words[x].does.includes(p.needs);
    // a word that left the spell book must not leave her at a river without a bridge
    made[p.id] = works(w) ? w : (Object.values(p.ideas).flat().find(works) ?? Object.keys(words).find(works));
  }
  return { v: 1, scene: chapter.scenes[scene].id, spot: spots[at].id, made, finished, plays };
}

export function createAdventureRun({ chapter, storage, stages, words, now = Date.now, rewards = defaultRewards }) {
  const learner = createLearner({ storage, stages, now });
  const history = createHistory({ storage, now });
  const spots = spotsOf(chapter);
  let state = readRun(storage, chapter, words);
  const save = () => storage.set(RUN_KEY(chapter.id), state);
  const indexOf = (id) => spots.findIndex((p) => p.id === id);
  save(); // opening the chapter starts it: the plane in her room has done its job

  /**
   * The next spot is done. result: a game's onResult ({ correct, firstTry, hintsUsed, tappedWords, totalWords, typed? });
   * a talk has none. word: what she made (a spell). A spot that is done already, or not yet her turn, changes nothing.
   */
  function finish(spotId, { result, word } = {}) {
    const nothing = { evt: null, paid: 0, levelUp: null, done: isComplete(), reward: null };
    const at = indexOf(spotId);
    if (at !== indexOf(state.spot) + 1) return nothing;
    const spot = spots[at];
    let evt = null;
    let paid = 0;
    let levelUp = null;
    if (result) {
      evt = learner.record(`${chapter.id}/${spotId}`, {
        correct: !!result.correct, firstTry: !!result.firstTry, hintsUsed: result.hintsUsed | 0, typed: !!result.typed,
        tappedWords: result.tappedWords | 0, totalWords: result.totalWords | 0, kind: 'real', stage: result.stage,
        words: word ? [word] : [],
      });
      paid = Number(rewards.onItemResult(storage, evt)?.sparkles) || 0;
      levelUp = learner.advanceIfReady() ?? null;
      history.onRecord({ ...evt, stage: learner.getStage() });
    }
    state = { ...state, scene: spot.scene, spot: spotId, made: word && Object.hasOwn(words, word) ? { ...state.made, [spotId]: word } : state.made };
    let reward = null;
    const done = isComplete();
    if (done) {
      reward = rewards.onQuestDone(storage, { id: chapter.id, reward: chapter.reward ?? REWARD, zone: chapter.zone }) ?? null;
      state = { ...state, finished: true };
    }
    save();
    return { evt, paid, levelUp, done, reward };
  }
  function isComplete() { return indexOf(state.spot) === spots.length - 1; }

  return {
    chapter, learner, finish, isComplete,
    place: () => ({ scene: state.scene, done: spots.slice(0, indexOf(state.spot) + 1).map((p) => p.id), at: state.spot }),
    made: () => ({ ...state.made }),
    enter(sceneId) {
      state = { ...state, scene: sceneId };
      save();
    },
    isFinished: () => state.finished,
    plays: () => state.plays,
    hint: (item, attempt) => learner.hintLadder(item, attempt),
    replay() {
      state = { ...state, scene: chapter.scenes[0].id, spot: null, made: {}, plays: state.plays + 1 };
      save();
    },
  };
}
