// The BP-D hint ladder as a pure state machine; GameFrame.jsx drives it and owns the show.
//   wrong try 1 -> step 1 "look again" (the world reacts, tricky grapheme glows)
//   wrong try 2 -> step 2 "sound it out" (graphemes light one by one with their sounds)
//   wrong try 3 -> step 3 "model" (the companion reads it, she taps it; the learner re-queues the item)
// A game with several rounds (Chain: one swap per round) keeps one ladder for the item: the step restarts each round,
// the item's result keeps the worst round.
export const STEPS = { LOOK: 1, SOUND: 2, MODEL: 3 };

export const createLadder = () => ({ wrongs: 0, step: 0, worst: 0, modeled: false });

/** A wrong pick: the next hint step (never above 3). */
export function ladderWrong(s) {
  const step = Math.min(STEPS.MODEL, s.step + 1);
  return { ...s, wrongs: s.wrongs + 1, step, worst: Math.max(s.worst, step), modeled: s.modeled || step === STEPS.MODEL };
}

/** A round finished correctly but the item goes on (next Chain swap): the hint step starts over. */
export const ladderNextRound = (s) => ({ ...s, step: 0 });

/**
 * The result the item reports (onResult): correct = she found it herself (not after the companion modelled it),
 * firstTry = no wrong pick at all, hintsUsed = the highest hint step shown (3 makes the learner re-queue it).
 * typed: she typed the answer (lib/typed.js); the key is only there when it is true.
 */
export function ladderResult(s, { tappedWords = 0, totalWords = 0, typed = false } = {}) {
  return { correct: !s.modeled, firstTry: s.wrongs === 0, hintsUsed: s.worst, tappedWords, totalWords, ...(typed && { typed: true }) };
}
