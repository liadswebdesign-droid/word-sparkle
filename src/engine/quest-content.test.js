// Content build rules for quest steps (content/README.md "Quest steps"; scripts/content-lib.mjs STEP_SHAPE).
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildContent, STEP_TYPES, EFFECTS } from '../../scripts/content-lib.mjs';

const REAL = path.resolve(import.meta.dirname, '../../content');
const DATA = ['stages.json', 'word-overrides.json', 'names.json', 'scramble-blocklist.json'];
function build(items) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quest-content-'));
  for (const f of DATA) fs.copyFileSync(path.join(REAL, f), path.join(dir, f));
  fs.writeFileSync(path.join(dir, 'f.json'), JSON.stringify({ items }));
  return buildContent({ contentDir: dir });
}
const rp = { id: 'rp', zone: 1, kind: 'real', game: 'read-pick', src: 'new', text: 'a red hat', pictures: ['🎩', '🐱'], picture: '🎩' };
const STEPS = {
  dialogue: { type: 'dialogue', speaker: 'unicorn', say: 'The Muddler has been extraordinarily mischievous today!' },
  sign: { type: 'read-sign', text: 'a hot bun', pictures: ['🍞', '🐟'], picture: '🍞' },
  pick: { type: 'pick-object', id: 'find-hen', text: 'the hen', pictures: ['🐔', '🐱', '🐷'], picture: '🐔' },
  magic: { type: 'magic-word', say: 'Which spell makes the buns steamy?', target: '🥐', choices: ['hot', 'hop'], answer: 'hot', effects: { hot: 'steam', hop: 'hop' }, oops: { hop: 'They hop about.' } },
};
const quest = (steps, extra = {}) => ({ id: 'q', zone: 1, kind: 'real', game: 'quest', src: 'new', title: 'Fix the bun hut', steps, ...extra });
const good = () => quest([STEPS.dialogue, 'rp', STEPS.sign, STEPS.pick, STEPS.magic], { payoff: { speaker: 'muddler', say: 'I only wanted a bun!' } });
const errorsOf = (q) => build([rp, q]).errors.join('\n');

describe('quest steps in the content build', () => {
  it('lists the step types and effects', () => {
    expect(STEP_TYPES).toEqual(['minigame', 'dialogue', 'read-sign', 'pick-object', 'magic-word']);
    expect(EFFECTS).toContain('steam');
  });

  it('story steps pass, get ids and tags; narrated lines are never tagged', () => {
    const { items, errors } = build([rp, good()]);
    expect(errors).toEqual([]);
    const q = items.find((it) => it.id === 'q');
    expect(q.steps[1]).toBe('rp');
    expect(q.steps[0]).toMatchObject({ id: 'q#0', type: 'dialogue' });
    expect(q.steps[0].words).toBeUndefined();
    expect(q.steps[2]).toMatchObject({ id: 'q#2', kind: 'real', stage: 1 });
    expect(q.steps[2].words.map((w) => w.word)).toEqual(['a', 'hot', 'bun']);
    expect(q.steps[3].id).toBe('q#find-hen');
    expect(q.steps[4]).toMatchObject({ id: 'q#4', stage: 1, graphemes: ['h', 'o', 't'], tricky: expect.any(String) });
    expect(q.steps[4].choiceWords.map((ws) => ws[0].word)).toEqual(['hot', 'hop']);
  });

  it('old quests made of item ids only stay valid', () => {
    expect(build([rp, quest(['rp'])]).errors).toEqual([]);
  });

  it('fails a reading step above the quest zone, naming the step field', () => {
    expect(errorsOf(quest([{ ...STEPS.sign, text: 'a drum' }]))).toMatch(/q \(zone 1\) reads at stage 2; above the zone: "drum".*\[in steps\[0\]\.text\]/);
    expect(errorsOf(quest([{ ...STEPS.magic, choices: ['hot', 'shop'], effects: { hot: 'steam' }, oops: undefined }]))).toMatch(/"shop".*steps\[0\]\.choices\[1\]/);
  });

  it('fails a dialogue or payoff with a missing or unknown speaker', () => {
    expect(errorsOf(quest([{ type: 'dialogue', say: 'Hi!' }]))).toMatch(/steps\[0\]\.speaker must be/);
    expect(errorsOf(quest([{ ...STEPS.dialogue, speaker: 'teacher' }]))).toMatch(/steps\[0\]\.speaker must be/);
    expect(errorsOf(quest(['rp'], { payoff: { say: 'Hi' } }))).toMatch(/payoff\.speaker must be/);
  });

  it('fails an unknown item id or an unknown step type', () => {
    expect(errorsOf(quest(['rp', 'nope']))).toMatch(/step "nope" is not an item/);
    expect(errorsOf(quest([{ type: 'dance' }]))).toMatch(/steps\[0\]\.type must be/);
  });

  it('checks each story step’s own fields', () => {
    expect(errorsOf(quest([{ ...STEPS.sign, picture: '🐶' }]))).toMatch(/steps\[0\]\.picture must be one of pictures/);
    expect(errorsOf(quest([{ ...STEPS.pick, pictures: ['hen', '🐱'] }]))).toMatch(/steps\[0\]\.pictures must be 2-4 distinct emoji/);
    expect(errorsOf(quest([{ ...STEPS.magic, effects: { hop: 'hop' } }]))).toMatch(/give the answer "hot" an effect/);
    expect(errorsOf(quest([{ ...STEPS.magic, effects: { hot: 'explode' } }]))).toMatch(/effects must map choices/);
    expect(errorsOf(quest([{ ...STEPS.magic, target: 'pig' }]))).toMatch(/target must be an emoji or a character/);
    expect(errorsOf(quest([{ ...STEPS.magic, choices: ['hot', 'hot dog'], effects: { hot: 'steam' }, oops: undefined }]))).toMatch(/2-3 distinct single words/);
    expect(errorsOf(quest([STEPS.pick, STEPS.pick]))).toMatch(/step ids must be distinct/);
  });
});
