// The same word must not keep coming back in practice (planner, 2026-12-18). Whole sessions of 60 items on the real content,
// in the open practice and in each map place. A repeat = an item whose word was in one of the 8 items before it; the chain
// after its scramble and a missed item that comes back are meant to repeat and are left out.
import { describe, expect, it } from 'vitest';
import { createSession, PLAYABLE } from './session.js';
import { PLACES } from './places.js';
import { typedPart } from './typed.js';
import { createRng } from '../play/rng.js';
import content from '../gen/content.json';
import stagesJson from '../../content/stages.json';

const { stages } = stagesJson;
const timer = { canStartNewItem: () => true, beginItem() {}, endItem() {} };
const PLACE_GAMES = [null, ...PLACES.map((p) => p.games)];
const memory = () => {
  const m = new Map();
  return { get: (k, fallback = null) => m.get(k) ?? fallback, set: (k, v) => m.set(k, structuredClone(v)) };
};
/** Written apart from the app's own list, so the two check each other. */
const wordsIn = (it) => {
  const one = it.game === 'chain' ? it.words.join(' ') : it.answer ? typedPart(it.answer) : it.game === 'read-pick' && !/\s/.test(it.text.trim()) ? it.text : '';
  return one.toLowerCase().replace(/[^a-z' ]/g, '').split(' ').filter(Boolean);
};

/** One girl's 60 items: { items, repeats (counted ones), avoidable (another item was there), sameConfidence }. */
function play({ stage, games, right, seed, n = 60 }) {
  const rng = createRng(seed);
  const s = createSession({ items: content.items, storage: memory(), stages, timer, games, now: () => Date.UTC(2026, 11, 18, 10), rng });
  s.startAt(stage);
  const out = { items: [], repeats: 0, avoidable: 0, sameConfidence: 0 };
  for (let i = 0; i < n; i++) {
    const last8 = out.items.slice(-8);
    const recent = new Set(last8.flatMap(wordsIn));
    const again = (it) => wordsIn(it).some((w) => recent.has(w));
    const open = content.items.filter((it) => PLAYABLE.includes(it.game) && !it.placement && it.stage <= s.cap());
    const { item, reason } = s.next();
    if (again(item) && reason !== 'follow-up' && reason !== 'requeue') {
      out.repeats++;
      if (open.some((it) => it.id !== out.items.at(-1)?.id && !again(it))) out.avoidable++;
    }
    if (reason === 'confidence' && last8.some((it) => it.id === item.id)) out.sameConfidence++;
    out.items.push(item);
    const ok = rng() < right;
    s.finish(item, { correct: true, firstTry: ok, hintsUsed: ok ? 0 : 1, tappedWords: 0, totalWords: 1 });
  }
  return out;
}
const SEEDS = [1, 2, 3];
const runs = (stage, right) => PLACE_GAMES.map((games) => SEEDS.map((seed) => play({ stage, games, right, seed })));
const sum = (list, key) => list.flat().reduce((a, r) => a + r[key], 0);

/** Measured with the item choice before this rule (the same girls and seeds): repeats in practice, then in each place. */
const BEFORE = {
  '2:1': '18%; 8% 12% 0% 30% 3% 2%', '2:0.6': '34%; 39% 30% 8% 41% 19% 39%',
  '6:1': '18%; 2% 5% 0% 28% 2% 0%', '6:0.6': '17%; 20% 11% 4% 24% 16% 19%',
  '10:1': '15%; 7% 2% 10% 18% 3% 8%', '10:0.6': '18%; 6% 13% 5% 25% 9% 19%',
};

describe('the same word does not keep coming back', () => {
  for (const stage of [2, 6, 10]) {
    for (const [who, right] of [['a perfect girl', 1], ['a girl at 60% first try', 0.6]]) {
      it(`stage ${stage}, ${who}: no repeat that another item could replace`, () => {
        const all = runs(stage, right);
        const share = (r) => `${((100 * sum(r, 'repeats')) / (60 * r.length)).toFixed(0)}%`;
        console.log(`stage ${stage}, ${who}, repeats in practice and in each place: before ${BEFORE[`${stage}:${right}`]}, now ${share(all[0])}; ${all.slice(1).map(share).join(' ')}`);
        expect(sum(all, 'avoidable')).toBe(0);
        expect(sum(all, 'sameConfidence')).toBe(0);
      }, 30000);
    }
  }
});
