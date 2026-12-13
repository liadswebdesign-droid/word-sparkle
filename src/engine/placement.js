// Placement check, "the Muddler's test" (PLAN T3.2, BP-A placement; notes §6). Pure: the bank, the random source and
// the clock are injected, so a test can play a whole check with a simulated child.
//
// The walk: a word ladder of sets of 10 probes (5 real + 5 nonsense "alien" words), starting at stage 2. A set passes
// at 9/10 with at least 4/5 nonsense, so no stage is ever passed on sight words alone; a second miss ends the set
// early (9/10 is out of reach). Pass -> up two stages (a passed set vouches for the stage it jumped over; without the
// jump a strong reader cannot reach stage 11 inside the probe cap). Fail -> try the stage just below the failure, above
// the best pass. The ladder stops when no untested stage is left between the best pass and the lowest failure. Below
// stage 1 the floor is the stage-0 letter-sound sweep. Then heart-word probes and one passage at the candidate stage
// confirm it: heart misses become weak patterns (they never move the stage, notes §6.3); a passage with more than a
// tenth of its words tapped for help, or with no question right, drops the stage by one (notes §6.4).
// Caps: the ladder stops at 54 probes or 6.5 minutes so the confirmation always fits; the whole check ends at 60 probes
// or 8 minutes, with the best stage found so far.

export const START_STAGE = 2;
export const SET_REAL = 5;
export const SET_NONSENSE = 5;
export const PASS_CORRECT = 9; // of 10
export const PASS_NONSENSE = 4; // of 5
export const JUMP = 2;
export const HEART_PROBES = 3;
export const PASSAGE_PROBES = 2; // a passage counts as its two questions
export const PASSAGE_MAX_TAPPED = 0.1; // more than this share of words tapped = under ~90% accuracy
export const MAX_PROBES = 60;
export const MAX_MINUTES = 8;
export const LADDER_PROBES = MAX_PROBES - HEART_PROBES - PASSAGE_PROBES - 1; // 54
export const LADDER_MINUTES = 6.5;

const isPassage = (it) => it.game === 'read-pick' && !!it.then;
const wordCount = (text) => text.trim().split(/\s+/).length;

function shuffle(list, rng) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * createPlacement({ bank, rng, now, start }) -> { next, answer, done, result }.
 * bank: the placement items (content/placement.json, tagged: src/gen/content.json items with placement: true).
 * rng: () => [0, 1), default Math.random. now: () => ms, default Date.now. The clock starts at creation.
 */
export function createPlacement({ bank, rng = Math.random, now = Date.now, start = START_STAGE } = {}) {
  if (!Array.isArray(bank) || bank.length === 0) throw new TypeError('createPlacement: bank must be a non-empty array of items');
  const words = {}; // stage -> { real: [], nonsense: [] }
  const hearts = [];
  const passages = [];
  for (const it of bank) {
    if (isPassage(it)) passages.push(it);
    else if (it.kind === 'heart') hearts.push(it);
    else if (it.kind === 'real' || it.kind === 'nonsense') ((words[it.zone] ??= { real: [], nonsense: [] })[it.kind]).push(it);
  }
  const maxStage = Math.max(...Object.keys(words).map(Number));
  for (let s = 0; s <= maxStage; s++) {
    const w = words[s];
    if (!w || w.real.length < SET_REAL || w.nonsense.length < SET_NONSENSE) {
      throw new Error(`createPlacement: stage ${s} needs ${SET_REAL} real and ${SET_NONSENSE} nonsense word probes`);
    }
  }
  if (!Number.isInteger(start) || start < 0 || start > maxStage) throw new RangeError(`createPlacement: start must be 0..${maxStage}`);

  const t0 = now();
  const minutes = () => (now() - t0) / 60000;
  const sets = {}; // stage -> { answered, correct, nonsenseCorrect, nonsenseMisses, misses: [pattern], result }
  const heartMisses = [];
  let phase = 'ladder';
  let stage = start; // the set being played
  let queue = [];
  let lastResult = null;
  let probes = 0;
  let pending = null;
  let candidate = null; // the ladder's stage, fixed when the ladder ends
  let heartQueue = [];
  let passage = null;
  let passageDrop = false;

  const passed = () => Object.keys(sets).map(Number).filter((s) => sets[s].result === 'pass');
  const failed = () => Object.keys(sets).map(Number).filter((s) => sets[s].result === 'fail');
  const bestPass = () => Math.max(-1, ...passed());
  const lowestFail = () => Math.min(maxStage + 1, ...failed().filter((s) => s > bestPass()));

  function ladderStage() {
    if (bestPass() >= 0) return bestPass();
    if (lowestFail() <= maxStage) return Math.max(0, lowestFail() - 1);
    return Math.max(0, start - 1); // no set finished at all: shortcut guess, the learner's level signal corrects it
  }

  function openSet(s) {
    stage = s;
    sets[s] = { answered: 0, correct: 0, nonsenseCorrect: 0, nonsenseMisses: 0, misses: [], result: null };
    const real = shuffle(words[s].real, rng).slice(0, SET_REAL);
    const nonsense = shuffle(words[s].nonsense, rng).slice(0, SET_NONSENSE);
    queue = real.flatMap((r, i) => [r, nonsense[i]]); // real first, then alternate
  }

  function endLadder() {
    candidate = ladderStage();
    phase = 'heart';
    heartQueue = shuffle(hearts.filter((h) => h.zone <= candidate), rng)
      .sort((a, b) => b.zone - a.zone) // the newest heart words first
      .slice(0, HEART_PROBES);
    const fit = passages.filter((p) => p.zone <= candidate).sort((a, b) => b.zone - a.zone);
    passage = fit[0] ?? null;
  }

  function afterSet(result) {
    lastResult = result;
    const lo = bestPass();
    const hi = lowestFail();
    if (hi - lo <= 1) return endLadder();
    openSet(lastResult === 'pass' ? Math.min(lo + JUMP, hi - 1) : hi - 1);
  }

  openSet(start);

  const options = (it) => shuffle(it.game === 'hear-pick' ? it.choices : it.pictures, rng);
  const capped = () => probes >= MAX_PROBES || minutes() >= MAX_MINUTES;

  function build() {
    if (phase === 'ladder') {
      if (probes >= LADDER_PROBES || minutes() >= LADDER_MINUTES) endLadder();
      else {
        const it = queue.shift();
        return { id: it.id, step: 'word', stage, kind: it.kind, item: it, options: options(it) };
      }
    }
    if (phase === 'heart') {
      if (heartQueue.length && probes + 1 <= MAX_PROBES) {
        const it = heartQueue.shift();
        return { id: it.id, step: 'heart', stage: it.zone, kind: 'heart', item: it, options: options(it) };
      }
      phase = 'passage';
    }
    if (phase === 'passage') {
      if (passage && probes + PASSAGE_PROBES <= MAX_PROBES) {
        const it = passage;
        return {
          id: it.id, step: 'passage', stage: it.zone, kind: it.kind, item: it, words: wordCount(it.text),
          questions: [it, it.then].map((q) => ({ say: q.say, picture: q.picture, options: shuffle(q.pictures, rng) })),
        };
      }
      phase = 'done';
    }
    return null;
  }

  /** The probe to show now (the same one until it is answered), or null when the check is over. */
  function next() {
    if (pending) return pending;
    if (phase === 'done' || capped()) {
      if (phase === 'ladder') candidate = ladderStage();
      phase = 'done';
      return null;
    }
    pending = build();
    return pending;
  }

  /**
   * answer(probeId, correct, detail?). One try per probe: placement gives no hints.
   * Passage: detail = { tapped (words she tapped for help), questionsRight (0-2) }; correct is ignored for it.
   */
  function answer(probeId, correct, detail = {}) {
    if (!pending || pending.id !== probeId) throw new Error(`answer: "${probeId}" is not the probe being shown`);
    const p = pending;
    pending = null;
    if (p.step === 'word') {
      probes++;
      const set = sets[p.stage];
      set.answered++;
      if (correct) set.correct++;
      else set.misses.push(p.item.pattern);
      if (p.kind === 'nonsense') {
        if (correct) set.nonsenseCorrect++;
        else set.nonsenseMisses++;
      }
      // 9/10 already includes "at most one miss", so the nonsense rule only bites on its own if the set sizes change;
      // it is kept explicit because it is the rule that matters (BP-A).
      const failedSet = set.answered - set.correct > SET_REAL + SET_NONSENSE - PASS_CORRECT ||
        set.nonsenseMisses > SET_NONSENSE - PASS_NONSENSE;
      const passedSet = set.correct >= PASS_CORRECT && set.nonsenseCorrect >= PASS_NONSENSE;
      if (failedSet || passedSet) {
        set.result = failedSet ? 'fail' : 'pass';
        afterSet(set.result);
      }
    } else if (p.step === 'heart') {
      probes++;
      if (!correct) heartMisses.push(p.item.pattern);
    } else {
      probes += PASSAGE_PROBES;
      const tapped = Math.max(0, detail.tapped | 0);
      const right = Number.isInteger(detail.questionsRight) ? detail.questionsRight : correct ? 2 : 0;
      passageDrop = tapped / p.words > PASSAGE_MAX_TAPPED || right === 0;
      passage = null;
      phase = 'done';
    }
  }

  /** True when the check is over (finished, or a cap reached). */
  const done = () => next() === null;

  /** { stage, weakPatterns, probes, minutes }. Valid at any time; final once done(). */
  function result() {
    const base = candidate ?? ladderStage();
    const final = passageDrop ? Math.max(0, base - 1) : base;
    const weak = [];
    for (const s of Object.keys(sets).map(Number).sort((a, b) => a - b)) {
      if (s <= final + 1) for (const pat of sets[s].misses) if (pat && !weak.includes(pat)) weak.push(pat);
    }
    for (const pat of heartMisses) if (!weak.includes(pat)) weak.push(pat);
    return { stage: final, weakPatterns: weak, probes, minutes: Math.round(minutes() * 10) / 10 };
  }

  return { next, answer, done, result };
}
