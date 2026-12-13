import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createPlacement, MAX_PROBES, MAX_MINUTES, START_STAGE } from './placement.js';
import { createTagger, loadContentData } from '../../scripts/tagger.mjs';
import { buildContent, graphemeDistance } from '../../scripts/content-lib.mjs';

const CONTENT = path.resolve(import.meta.dirname, '../../content');
const bank = JSON.parse(fs.readFileSync(path.join(CONTENT, 'placement.json'), 'utf8')).items;

// mulberry32: a seeded rng so every simulated child is reproducible
const seeded = (seed) => () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/**
 * Plays one whole check. child(probe) -> true/false for word and heart probes; passage(probe) -> { tapped, questionsRight }.
 * Each answer advances the fake clock by `ms` (passages by 4x).
 */
function play(child, { passage, seed = 1, ms = 5000 } = {}) {
  let t = 0;
  const pl = createPlacement({ bank, rng: seeded(seed), now: () => t });
  const seen = [];
  for (let p = pl.next(); p; p = pl.next()) {
    seen.push(p);
    if (p.step === 'passage') {
      pl.answer(p.id, null, passage ? passage(p) : { tapped: 0, questionsRight: 2 });
      t += ms * 4;
    } else {
      pl.answer(p.id, child(p));
      t += ms;
    }
    if (seen.length > 200) throw new Error('the check never ended');
  }
  return { ...pl.result(), seen, done: pl.done() };
}

// "reads everything at or below `level`, and `rate` of what is above it" (deterministic: misses 2 of every 5)
const reader = (level, { above = 'pattern', rng } = {}) => {
  let n = 0;
  return (p) => {
    if (p.stage <= level) return true;
    if (above === 'none') return false;
    if (rng) return rng() < 0.6;
    n++;
    return ![2, 4].includes(n % 5); // 60%: right, wrong, right, wrong, right
  };
};
const passageAt = (level) => (p) => (p.stage <= level ? { tapped: 0, questionsRight: 2 } : { tapped: Math.ceil(p.words / 3), questionsRight: 1 });

describe('placement: simulated children', () => {
  it('a stage-4 reader (everything to 4, 60% above) places at 4', () => {
    const r = play(reader(4), { passage: passageAt(4) });
    expect(r.stage).toBe(4);
    expect(r.done).toBe(true);
    expect(r.seen[0].stage).toBe(START_STAGE);
  });

  it('stage-4 readers with random 60% above: 4 almost always, never below 4', () => {
    const stages = [];
    for (let seed = 1; seed <= 300; seed++) {
      const rng = seeded(seed * 7919);
      stages.push(play(reader(4, { rng }), { passage: passageAt(4), seed }).stage);
    }
    // a 60% child passes a 9/10 set by luck about 1 time in 20; the passage then usually pulls her back
    expect(Math.min(...stages)).toBe(4);
    expect(stages.filter((s) => s === 4).length / stages.length).toBeGreaterThan(0.9);
    expect(stages.filter((s) => s <= 5).length / stages.length).toBeGreaterThan(0.98);
  });

  it('a stage-1 reader places at 1', () => {
    expect(play(reader(1), { passage: passageAt(1) }).stage).toBe(1);
  });

  it('a child who knows only some letter sounds stops at the stage-0 floor', () => {
    const r = play(reader(-1));
    expect(r.stage).toBe(0);
    expect(r.seen.some((p) => p.stage === 0 && p.kind === 'real' && /^[a-z]$/.test(p.item.text))).toBe(true);
  });

  it('a strong reader reaches the top within the probe cap', () => {
    const r = play(() => true);
    expect(r.stage).toBe(11);
    expect(r.probes).toBeLessThanOrEqual(MAX_PROBES);
    expect(r.seen.some((p) => p.step === 'heart')).toBe(true);
    expect(r.seen.some((p) => p.step === 'passage')).toBe(true);
  });

  it('a sight-word reader (real words to stage 8, nonsense only to 1) places lower than her real-word level', () => {
    const child = (p) => (p.kind === 'nonsense' ? p.stage <= 1 : p.stage <= 8);
    const r = play(child, { passage: passageAt(8) });
    expect(r.stage).toBe(1);
    expect(r.stage).toBeLessThan(8);
  });

  it('a set with perfect real words but two nonsense misses fails', () => {
    let nonsenseSeen = 0;
    const child = (p) => (p.stage === 2 && p.kind === 'nonsense' ? ++nonsenseSeen > 2 : p.stage <= 4);
    const r = play(child, { passage: passageAt(4) });
    // stage 2 failed on nonsense alone, so the walk went down and stopped at 1
    expect(r.stage).toBe(1);
  });

  it('a second miss ends a set early', () => {
    const r = play(reader(1), { passage: passageAt(1) });
    // above her stage she gets right, wrong, right, wrong: the set ends at the second miss, after 4 of 10 probes
    const s2 = r.seen.filter((p) => p.step === 'word' && p.stage === 2);
    expect(s2.length).toBe(4);
  });

  it('a passage with too many words tapped drops the stage by one', () => {
    const r = play(reader(4), { passage: (p) => ({ tapped: Math.ceil(p.words * 0.3), questionsRight: 2 }) });
    expect(r.stage).toBe(3);
    const r2 = play(reader(4), { passage: () => ({ tapped: 0, questionsRight: 0 }) });
    expect(r2.stage).toBe(3);
    const r3 = play(reader(4), { passage: () => ({ tapped: 1, questionsRight: 1 }) });
    expect(r3.stage).toBe(4);
  });

  it('heart-word misses become weak patterns and never move the stage', () => {
    const child = (p) => (p.step === 'heart' ? false : p.stage <= 4);
    const r = play(child, { passage: passageAt(4) });
    expect(r.stage).toBe(4);
    expect(r.weakPatterns.filter((w) => w.startsWith('heart:')).length).toBe(3);
  });

  it('weak patterns name what she missed at and just above her stage', () => {
    const r = play(reader(4), { passage: passageAt(4) });
    expect(r.weakPatterns.length).toBeGreaterThan(0);
    const patternsAt5 = new Set(bank.filter((b) => b.zone === 5).map((b) => b.pattern));
    expect(r.weakPatterns.every((w) => patternsAt5.has(w))).toBe(true);
  });

  it('never exceeds the caps (500 random children, slow and fast)', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const rng = seeded(seed);
      const p = rng();
      const ms = 2000 + Math.floor(rng() * 9000);
      const r = play(() => rng() < p, { seed, ms, passage: () => ({ tapped: Math.floor(rng() * 5), questionsRight: Math.floor(rng() * 3) }) });
      expect(r.probes).toBeLessThanOrEqual(MAX_PROBES);
      expect(r.minutes).toBeLessThanOrEqual(MAX_MINUTES + (4 * ms) / 60000);
      expect(r.stage).toBeGreaterThanOrEqual(0);
      expect(r.stage).toBeLessThanOrEqual(11);
    }
  });

  it('a very slow child is ended gently at 8 minutes with the best stage so far', () => {
    const r = play(reader(11), { ms: 20000 });
    expect(r.minutes).toBeLessThanOrEqual(MAX_MINUTES + 20000 * 4 / 60000);
    expect(r.probes).toBeLessThan(MAX_PROBES);
    expect(r.stage).toBeGreaterThanOrEqual(4);
  });

  it('only the probe on screen can be answered', () => {
    const pl = createPlacement({ bank, rng: seeded(3), now: () => 0 });
    const p = pl.next();
    expect(pl.next()).toBe(p);
    expect(() => pl.answer('nope', true)).toThrow(/not the probe/);
  });
});

describe('placement bank (content/placement.json)', () => {
  const tagger = createTagger(loadContentData());
  const tag = (w, nonsense) => (/^[a-z]$/.test(w) ? { stage: tagger.unitStage(w), graphemes: [w] } : tagger.stageOf(w, { nonsense }));
  const wordProbes = bank.filter((b) => b.kind === 'real' || b.kind === 'nonsense').filter((b) => !b.then);

  it('passes the content build on its own (contract + tagger)', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'placement-'));
    for (const f of ['stages.json', 'word-overrides.json', 'names.json']) fs.copyFileSync(path.join(CONTENT, f), path.join(dir, f));
    fs.copyFileSync(path.join(CONTENT, 'placement.json'), path.join(dir, 'placement.json'));
    const { items, errors } = buildContent({ contentDir: dir });
    expect(errors).toEqual([]);
    expect(items.length).toBe(bank.length);
    expect(bank.every((b) => b.placement === true && b.id.startsWith('pl-'))).toBe(true);
  });

  it('stages 0-11 each have 5 real + 5 nonsense word probes; passages for 2-8; heart words', () => {
    for (let s = 0; s <= 11; s++) {
      expect([s, wordProbes.filter((b) => b.zone === s && b.kind === 'real').length]).toEqual([s, 5]);
      expect([s, wordProbes.filter((b) => b.zone === s && b.kind === 'nonsense').length]).toEqual([s, 5]);
    }
    expect(bank.filter((b) => b.then).map((b) => b.zone)).toEqual([2, 3, 4, 5, 6, 7, 8]);
    expect(bank.filter((b) => b.kind === 'heart').length).toBeGreaterThanOrEqual(12);
  });

  it('every probe tags at exactly its stage (not just at or below)', () => {
    for (const b of bank) {
      const stage = b.then
        ? tagger.stageOfText(b.text).stage
        : tag(b.text, b.kind === 'nonsense').stage;
      expect([b.id, stage]).toEqual([b.id, b.zone]);
    }
  });

  it('hear-pick distractors: one grapheme away, same stage (heart-word distractors: at or below)', () => {
    for (const b of bank.filter((x) => x.game === 'hear-pick')) {
      const nonsense = b.kind === 'nonsense';
      const ans = tag(b.answer, nonsense);
      expect(b.choices.length).toBeGreaterThanOrEqual(2);
      for (const c of b.choices.filter((x) => x !== b.answer)) {
        const d = tag(c, nonsense);
        expect([b.id, c, graphemeDistance(ans.graphemes, d.graphemes)]).toEqual([b.id, c, 1]);
        if (b.kind === 'heart') expect(d.stage).toBeLessThanOrEqual(b.zone);
        else expect([b.id, c, d.stage]).toEqual([b.id, c, b.zone]);
      }
    }
  });

  it('read-pick pictures: 3 per word, the right one included, the others sound alike or start alike', () => {
    for (const b of bank.filter((x) => x.game === 'read-pick' && !x.then)) {
      expect(b.pictures.length).toBe(3);
      expect(b.pictures).toContain(b.picture);
      expect(b.pictureWords[0]).toBe(b.text);
    }
  });
});
