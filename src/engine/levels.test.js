// The level rules played by simulated girls on the real content (ROUND1-SPEC T5B.2): whole practice sessions, 40 items a
// day. Fixed seeds; the targets are shares and medians with some margin, because a lucky or unlucky run is part of it.
import { describe, expect, it } from 'vitest';
import { createSession, PLAYABLE } from '../lib/session.js';
import { createLearner } from './learner.js';
import { isTyped } from '../lib/typed.js';
import content from '../gen/content.json';
import stagesJson from '../../content/stages.json';

const { stages } = stagesJson;
const TOP = stages.length - 1;
const timer = { canStartNewItem: () => true, beginItem() {}, endItem() {} };
const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const seeded = (seed) => () => { // mulberry32
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const memory = () => {
  const m = new Map();
  return { get: (k, fallback = null) => m.get(k) ?? fallback, set: (k, v) => m.set(k, structuredClone(v)) };
};

/** The rules before this round: 18 of the last 20 at her stage, spelling included, for one stage up. Never down. */
function oldRules({ storage, now }) {
  const learner = createLearner({ storage, stages, now });
  let recent = [];
  return {
    learner,
    next: () => learner.nextItem(content.items.filter((it) => PLAYABLE.includes(it.game) && !it.placement && it.stage <= learner.getStage())),
    finish(item, r) {
      learner.record(item.id, { ...r, kind: item.kind, pattern: item.pattern, stage: item.stage });
      if (item.stage >= learner.getStage()) recent = [...recent, r.firstTry].slice(-20);
      if (recent.length < 20 || recent.filter(Boolean).length < 18 || learner.getStage() === TOP) return;
      learner.setStage(learner.getStage() + 1);
      recent = [];
    },
  };
}
const newRules = ({ storage, now }) => createSession({ items: content.items, storage, stages, timer, now });

/** child(item, typed) -> [chance right first try, chance right by the second]. Returns her stage after each item. */
function play(child, { rules = newRules, start, items, until = null, seed }) {
  const rng = seeded(seed);
  const storage = memory();
  let day = 0;
  const now = () => Date.UTC(2026, 11, 18 + day, 10);
  createLearner({ storage, stages, now }).setStage(start);
  let s = rules({ storage, now });
  const path = [];
  while (path.length < items && path.at(-1) !== until) {
    if (path.length && path.length % 40 === 0) day++;
    const { item } = s.next();
    const typed = isTyped(item);
    const [first, second] = child(item, typed);
    const x = rng();
    const hintsUsed = x < first ? 0 : x < second ? 1 : 3;
    s.finish(item, { correct: hintsUsed < 3, firstTry: hintsUsed === 0, hintsUsed, tappedWords: 0, totalWords: 1, ...(typed && { typed }) });
    path.push(s.learner.getStage());
  }
  return path;
}

describe('a girl the stages are too easy for', () => {
  const toTheTop = (child, rules, seeds) => seeds.map((seed) => play(child, { rules, start: 4, items: 1500, until: TOP, seed }).length);
  it('a strong one (95% first try) is at stage 11 from stage 4 in far fewer items than with the old rules', () => {
    const child = () => [0.95, 0.99];
    const now = median(toTheTop(child, newRules, SEEDS));
    const before = median(toTheTop(child, oldRules, SEEDS));
    console.log(`stage 4 -> 11, 95% first try, median items: ${now} now, ${before} with the old rules`);
    expect(now).toBeLessThan(before * 0.75);
  }, 120000);
  it('a great reader with weak spelling (97%; typed 40%, 80% by the second try) still moves up', () => {
    const child = (item, typed) => (typed ? [0.4, 0.8] : [0.97, 0.99]);
    const now = toTheTop(child, newRules, SEEDS);
    const before = toTheTop(child, oldRules, SEEDS.slice(0, 3));
    console.log(`stage 4 -> 11, weak spelling, median items: ${median(now)} now, ${median(before)} with the old rules (1500 = not there yet)`);
    expect(median(now)).toBeLessThan(450);
    expect(Math.min(...before)).toBe(1500);
  }, 120000);
});

describe('a girl who reads at 85% on her level', () => {
  const LEVEL = 5;
  const RATE = [0.95, 0.85, 0.6, 0.35, 0.15]; // one stage below her level, at it, and 1, 2, 3+ above
  // typed: right by the second try as often as she reads right on the first
  const child = (item, typed) => {
    const p = RATE[Math.max(-1, Math.min(3, item.stage - LEVEL)) + 1];
    return typed ? [0.7 * p, p] : [p, p + (1 - p) * 0.6];
  };
  it('stays near her level over 300 items', () => {
    const off = SEEDS.flatMap((seed) => play(child, { start: LEVEL, items: 300, seed })).map((s) => s - LEVEL);
    const share = (f) => off.filter(f).length / off.length;
    console.log(`85% reader, share of items at -1 / 0 / +1 / +2 / +3: ${[-1, 0, 1, 2, 3].map((d) => share((x) => x === d).toFixed(3)).join(' / ')}`);
    expect(share((x) => Math.abs(x) <= 1)).toBeGreaterThan(0.85);
    expect(share((x) => x >= 2)).toBeLessThan(0.15);
    expect(share((x) => x >= 3)).toBeLessThanOrEqual(0.01);
  }, 120000);
  it('placed 3 stages too high, she comes back', () => {
    const back = SEEDS.map((seed) => play(child, { start: LEVEL + 3, items: 300, seed }).findIndex((s) => s <= LEVEL + 1) + 1);
    console.log(`placed +3, items until within one stage: median ${median(back)}, longest ${Math.max(...back)}`);
    expect(Math.min(...back)).toBeGreaterThan(0); // every one of them
    expect(median(back)).toBeLessThanOrEqual(35);
  }, 120000);
});
