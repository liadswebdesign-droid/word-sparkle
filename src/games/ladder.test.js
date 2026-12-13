import { describe, it, expect } from 'vitest';
import { createLadder, ladderWrong, ladderNextRound, ladderResult, STEPS } from './ladder.js';
import { createLearner } from '../engine/learner.js';
import { arrange, scramble, RUDE } from './shuffle.js';
import { pickCelebration, CELEBRATIONS } from './GameFrame.jsx';
import stagesJson from '../../content/stages.json';

const mem = () => {
  const m = new Map();
  return { get: (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), set: (k, v) => m.set(k, JSON.stringify(v)) };
};

describe('GameFrame hint ladder (BP-D)', () => {
  it('right first time: firstTry, no hints', () => {
    expect(ladderResult(createLadder())).toMatchObject({ correct: true, firstTry: true, hintsUsed: 0 });
  });

  it('right on try 2: correct but not first try, one hint (look again)', () => {
    const s = ladderWrong(createLadder());
    expect(s.step).toBe(STEPS.LOOK);
    expect(ladderResult(s)).toMatchObject({ correct: true, firstTry: false, hintsUsed: 1 });
  });

  it('steps go look-again -> sound-out -> model and stop there', () => {
    let s = createLadder();
    const steps = [];
    for (let i = 0; i < 4; i++) steps.push((s = ladderWrong(s)).step);
    expect(steps).toEqual([1, 2, 3, 3]);
  });

  it('3 wrong tries: the companion models it, the result re-queues the item later this session', () => {
    let s = createLadder();
    s = ladderWrong(ladderWrong(ladderWrong(s)));
    const r = ladderResult(s, { tappedWords: 0, totalWords: 1 });
    expect(r).toEqual({ correct: false, firstTry: false, hintsUsed: 3, tappedWords: 0, totalWords: 1 });
    const L = createLearner({ storage: mem(), stages: stagesJson.stages, now: () => Date.UTC(2026, 11, 13, 10) });
    const pool = ['a', 'b', 'c', 'd'].map((id) => ({ id, kind: 'real', stage: 1 }));
    L.record('a', { ...r, kind: 'real' });
    L.record('b', { correct: true, firstTry: true, hintsUsed: 0, kind: 'real' });
    L.record('c', { correct: true, firstTry: true, hintsUsed: 0, kind: 'real' });
    expect(L.nextItem(pool)).toMatchObject({ item: { id: 'a' }, reason: 'requeue' });
  });

  it('a multi-round item (Chain) restarts the step each round but reports its worst round', () => {
    let s = ladderWrong(ladderWrong(createLadder())); // round 1: two misses
    s = ladderNextRound(s);
    expect(s.step).toBe(0);
    s = ladderWrong(s); // round 2: one miss
    expect(s.step).toBe(1);
    expect(ladderResult(s)).toMatchObject({ correct: true, firstTry: false, hintsUsed: 2 });
  });
});

describe('celebrations', () => {
  it('rotates at least six kinds and never repeats one twice in a row', () => {
    expect(CELEBRATIONS.length).toBeGreaterThanOrEqual(6);
    let last = null;
    for (let i = 0; i < 200; i++) {
      const c = pickCelebration();
      expect(c).not.toBe(last);
      last = c;
    }
  });
});

describe('choice order and scramble', () => {
  it('never puts the answer where the previous item had it', () => {
    let prev = -1;
    for (let i = 0; i < 100; i++) {
      const out = arrange(['a', 'b', 'c'], 0, { avoid: prev });
      const pos = out.indexOf('a');
      expect(pos).not.toBe(prev);
      prev = pos;
    }
  });

  it('a scramble never spells the answer, a real word or a rude word', () => {
    const tiles = ['c', 'a', 't'].map((text) => ({ text }));
    const real = new Set(['act', 'cat']);
    for (let i = 0; i < 50; i++) {
      const w = scramble(tiles, 'cat', { isReal: (x) => real.has(x) }).map((t) => t.text).join('');
      expect(['cat', 'act', ...RUDE]).not.toContain(w);
    }
  });
});
