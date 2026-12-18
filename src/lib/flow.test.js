// No long runs of tapping or of typing in practice (ROUND2-SPEC T5B.4c): whole weeks on the real content, in her room, in each map
// place and going from one to the other. Fixed seeds.
import { describe, expect, it } from 'vitest';
import { createSession } from './session.js';
import { PLACES } from './places.js';
import { isTyped } from './typed.js';
import { READING_RUN, TYPING_RUN } from '../engine/learner.js';
import { createRng } from '../play/rng.js';
import content from '../gen/content.json';
import stagesJson from '../../content/stages.json';

const { stages } = stagesJson;
const timer = { canStartNewItem: () => true, beginItem() {}, endItem() {} };
const memory = () => {
  const m = new Map();
  return { get: (k, fallback = null) => m.get(k) ?? fallback, set: (k, v) => m.set(k, structuredClone(v)) };
};

/** Her longest runs, { read, typed }, over `days` days of 40 items; where(i) -> the games of the place she is in. */
function longestRuns({ start, where, seed, days = 4 }) {
  const rng = createRng(seed);
  const order = createRng(`order ${seed}`);
  const storage = memory();
  let day = 0;
  const open = (games) => createSession({ items: content.items, storage, stages, timer, games, now: () => Date.UTC(2026, 11, 18 + day, 10), rng: order });
  open(null).startAt(start);
  const run = { read: 0, typed: 0 };
  const longest = { read: 0, typed: 0 };
  for (; day < days; day++) {
    for (let i = 0; i < 40; i += 8) {
      const s = open(where(day * 5 + i / 8));
      for (let k = 0; k < 8; k++) {
        const { item } = s.next();
        const typed = isTyped(item);
        const [first, second] = typed ? [0.6, 0.85] : [0.85, 0.94];
        const x = rng();
        const hintsUsed = x < first ? 0 : x < second ? 1 : 3;
        s.finish(item, { correct: hintsUsed < 3, firstTry: hintsUsed === 0, hintsUsed, tappedWords: 0, totalWords: 1, ...(typed && { typed }) });
        const [kind, other] = typed ? ['typed', 'read'] : ['read', 'typed'];
        run[other] = 0;
        longest[kind] = Math.max(longest[kind], ++run[kind]);
      }
    }
  }
  return longest;
}

describe('the longest run', () => {
  // stage 0 has four words to type in all: she may run out of them there
  const girls = [1, 2, 4, 5, 8, 10].map((start, i) => ({ start, seed: i + 1 }));
  const places = [['her room', () => null], ...PLACES.map((p) => [`the ${p.art}`, () => p.games]), ['one place after the other', (n) => PLACES[n % PLACES.length].games]];
  for (const [name, where] of places) {
    it(`in ${name}: ${READING_RUN} reading items, ${TYPING_RUN} typed ones`, () => {
      const runs = girls.map((g) => longestRuns({ ...g, where }));
      console.log(`longest runs in ${name}, reading/typed: ${runs.map((r) => `${r.read}/${r.typed}`).join(' ')}`);
      expect(Math.max(...runs.map((r) => r.read))).toBeLessThanOrEqual(READING_RUN);
      expect(Math.max(...runs.map((r) => r.typed))).toBeLessThanOrEqual(TYPING_RUN);
    }, 60000);
  }
});
