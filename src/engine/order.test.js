import { describe, it, expect } from 'vitest';
import { createLearner } from '/Users/liad/Documents/Avatar Reader/app/src/engine/learner.js';
import stagesJson from '/Users/liad/Documents/Avatar Reader/app/content/stages.json';
import content from '/Users/liad/Documents/Avatar Reader/app/src/gen/content.json';
const mem = () => { const m = new Map(); return { get: (k) => m.get(k), set: (k, v) => m.set(k, v) }; };
describe('new items start at her stage', () => {
  it('stage-3 girl gets stage-3 items, games vary', () => {
    const L = createLearner({ storage: mem(), stages: stagesJson.stages, now: () => Date.parse('2026-12-13T10:00:00Z') });
    L.setStage(3);
    const pool = content.items.filter((x) => !x.placement && !['message', 'quest'].includes(x.game) && x.stage <= 3);
    const seen = [];
    for (let i = 0; i < 8; i++) { const { item } = L.nextItem(pool); seen.push([item.stage, item.game]); L.record(item.id, { correct: true, firstTry: true, hintsUsed: 0, tappedWords: 0, totalWords: 1, kind: item.kind, pattern: item.pattern }); }
    console.log(JSON.stringify(seen));
    expect(seen.every(([s]) => s === 3)).toBe(true);
    expect(new Set(seen.map(([, g]) => g)).size).toBeGreaterThan(2);
  });
});
