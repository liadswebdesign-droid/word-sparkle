// The typed challenge, "the garden gates" (ROUND1-SPEC T5B.2): once per girl, a short run of harder items that finds her
// real reading stage. Pure: storage, timer, clock and the random source are injected; screens/Challenge.jsx renders it.
//
//   if (challengeWaiting(storage)) ...            // the Hub's Play opens it instead of practice
//   const run = createChallengeRun({ items, storage, stages, timer });
//   run.next()            -> the item to play now, or null when it is over (the party). Begins the timer item.
//   run.finish(result)    -> the game's onResult: learner, history and sparkles, like any practice item
//   run.leave()           -> she leaves (Back, or on from the party): ends the timer item
//   run.hint(item, n)     -> learner.hintLadder
//
// The walk: it starts one stage above hers. A step is 4 items of one stage: 2 she types and 2 she reads for meaning. A
// typed item passes when she is right by the second try, a reading item on the first. A step passes with 3 of 4 and both
// reading items right; then that stage is hers at once (so leaving half way keeps it) and the next step is one stage up.
// The first step that does not pass ends it, and so do 5 steps. It never lowers her stage. A step that can
// no longer pass is still played to its last item: the party must not look like the answer to a mistake.
// Once: the first item marks it done for good. Leaving on the opening page does not use it up.
import { createLearner } from './learner.js';
import { createHistory } from './history.js';
import { onItemResult } from '../lib/rewards.js';
import { isTyped } from '../lib/typed.js';
import { itemWords } from '../lib/itemwords.js';

export const CHALLENGE_KEY = 'challenge'; // { v: 1, state: 'waiting' | 'done' }; 'waiting' is set by store.js migration 3
export const TYPED_ITEMS = 2;
export const READING_ITEMS = 2;
export const PASS_RIGHT = 3; // of 4
export const MAX_STEPS = 5;
export const TYPED_HINTS = 1; // a typed item passes when she is right by the second try

const words = (it) => String(it.text ?? '').trim().split(/\s+/).length;

/** Is the challenge waiting for her? Only for a girl who already had a stage when the update came. */
export const challengeWaiting = (storage) =>
  storage.get(CHALLENGE_KEY, null)?.state === 'waiting' && storage.get('learner', null) != null;

/**
 * The 4 items of one step, typed and reading in turn. stats: her learner items ({ id: { lastAt } }). Items she has not
 * seen come first; seen ones only fill a gap. Typed: two different games and words when there are two. Reading: passages with
 * questions first, then the longest texts; never a single word.
 */
export function pickStep({ items, stage, stats = {}, rng = Math.random }) {
  const here = items.filter((it) => it.stage === stage && !it.placement);
  const lastAt = (it) => stats[it.id]?.lastAt ?? -1;
  const typed = here.filter(isTyped).map((it) => ({ it, r: rng() })).sort((a, b) => lastAt(a.it) - lastAt(b.it) || a.r - b.r).map((x) => x.it);
  const one = typed[0];
  const unseen = typed.filter((it) => lastAt(it) < 0);
  const sameWord = (it) => itemWords(it).some((w) => itemWords(one).includes(w));
  const two = unseen.find((it) => it !== one && it.game !== one.game && !sameWord(it)) ?? typed[1];
  const reading = here.filter((it) => it.game === 'read-pick' && words(it) > 1)
    .sort((a, b) => lastAt(a) - lastAt(b) || !!b.questions - !!a.questions || words(b) - words(a))
    .slice(0, READING_ITEMS);
  return [one, reading[0], two, reading[1]].filter(Boolean);
}

/** Does one item of a step pass? */
export const itemPasses = (item, r) => {
  const hints = r?.hintsUsed | 0;
  return isTyped(item) ? !!r?.correct && hints <= TYPED_HINTS : !!r?.correct && !!r?.firstTry && hints === 0;
};

export function createChallengeRun({ items, storage, stages, timer, now = Date.now, rng = Math.random }) {
  const learner = createLearner({ storage, stages, now });
  const history = createHistory({ storage, now });
  const top = stages.length - 1;
  let stage = Math.min(top, learner.getStage() + 1); // a girl at the last stage plays one step of it, like her sister
  let steps = 0;
  let queue = [];
  let passes = []; // this step's results: { typed, ok }
  let over = false;
  let current = null;
  let holding = false; // a timer item is open

  function openStep() {
    queue = steps < MAX_STEPS ? pickStep({ items, stage, stats: storage.get('learner', null)?.items, rng }) : [];
    passes = [];
    if (queue.length < TYPED_ITEMS + READING_ITEMS) over = true; // the cap, or no content: the party
  }

  function closeStep() {
    steps++;
    const passed = passes.filter((p) => p.ok).length >= PASS_RIGHT && passes.every((p) => p.typed || p.ok);
    if (passed) learner.raiseTo(stage);
    if (!passed || stage >= top) over = true;
    else stage++;
  }

  function next() {
    if (current) return current; // the same one until it is answered
    if (!over && !queue.length) openStep();
    // Past the daily limit no new item starts. The last one stays open for the timer, so Rest waits until after the party.
    if (over || !timer.canStartNewItem()) {
      over = true;
      return null;
    }
    if (steps === 0 && !passes.length) {
      storage.set(CHALLENGE_KEY, { v: 1, state: 'done' });
      learner.setStage(learner.getStage()); // an empty level window, however the challenge ends
    }
    leave();
    current = queue.shift();
    holding = true;
    timer.beginItem();
    return current;
  }

  function finish(result) {
    if (!current) return null;
    const item = current;
    current = null;
    const evt = learner.record(item.id, { ...result, kind: item.kind, pattern: item.pattern, stage: item.stage, words: itemWords(item), probe: true });
    passes.push({ typed: isTyped(item), ok: itemPasses(item, result) });
    if (!queue.length) closeStep();
    history.onRecord({ ...evt, stage: learner.getStage() });
    onItemResult(storage, evt);
    return evt;
  }

  function leave() {
    if (!holding) return;
    holding = false;
    timer.endItem();
  }

  return { next, finish, leave, learner, hint: (item, attempt) => learner.hintLadder(item, attempt) };
}
