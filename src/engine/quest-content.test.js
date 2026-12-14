// Content build rules for quest steps (content/README.md "Quest steps"; scripts/content-lib.mjs STEP_SHAPE).
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildContent, STEP_TYPES, EFFECTS, QUEST_FORMATS } from '../../scripts/content-lib.mjs';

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
    expect(STEP_TYPES).toEqual(['minigame', 'dialogue', 'read-sign', 'pick-object', 'magic-word', 'explore', 'lock', 'use-item', 'follow-directions', 'code', 'go', 'suspect', 'recipe']);
    expect(EFFECTS).toContain('steam');
    expect(QUEST_FORMATS).toEqual(['show', 'hunt', 'escape', 'detective', 'errand', 'recipe']);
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

describe('escape steps in the content build', () => {
  const rooms = { shop: { art: 'room-bakery', hotspots: [
    { id: 'pot', pic: '🍲', x: 20, y: 40, name: 'the pot' },
    { id: 'box', pic: '📦', x: 50, y: 70, name: 'the box', peek: '🧦', oops: 'A sock!' },
    { id: 'cat', pic: '🐱', x: 80, y: 70, name: 'the cat', peek: 'muddler' },
    { id: 'rug', art: 'furn-rug', x: 40, y: 85, size: 1.8, name: 'the rug' }] } };
  const things = { hat: { pic: '🎩', name: 'the hat' }, jam: { pic: '🍓', name: 'the jam' } };
  const S = {
    explore: { type: 'explore', id: 'room', room: 'shop', finds: [{ id: 'hat', text: 'The hat is in the box.', focus: 'box', at: 'box', gives: 'hat' }] },
    use: { type: 'use-item', id: 'use', room: 'shop', text: 'Pop the hat on the cat.', thing: 'hat', at: 'cat', oops: { pot: 'A hat on a pot?' } },
    spell: { type: 'lock', id: 'door', lock: 'door', mode: 'spell', say: 'Fix the sign!', text: 'the ___ hut', answer: 'bun', picture: '🍞' },
    pass: { type: 'lock', id: 'pw', lock: 'door', mode: 'password', say: 'Pick the word!', text: 'Yum! A hot ___!', choices: ['bun', 'bug'], answer: 'bun', oops: { bug: 'Yuck!' } },
    follow: { type: 'follow-directions', id: 'trick', room: 'shop', text: 'Tap the pot. Tap the cat.', taps: ['pot', 'cat'], gives: 'jam' },
    code: { type: 'code', id: 'chest', lock: 'chest', text: 'a cup, a pan, a bun', order: ['☕', '🍳', '🍞'], gives: 'jam' },
  };
  const esc = (steps, extra = {}) => quest(steps, { rooms, things, ...extra });
  const errs = (q) => build([q]).errors.join('\n');

  it('a valid escape quest builds: finds get ids and tags, a spelling lock gets safe tiles, a password its choice words', () => {
    const { items, errors } = build([esc([STEPS.dialogue, S.spell, S.explore, S.use, S.follow, S.code, S.pass])]);
    expect(errors).toEqual([]);
    const q = items.find((it) => it.id === 'q');
    expect(q.steps[1]).toMatchObject({ id: 'q#door', kind: 'real', stage: 1, graphemes: ['b', 'u', 'n'] });
    expect(q.steps[1].tiles.slice().sort()).toEqual(['b', 'n', 'u']);
    expect(q.steps[1].tiles.join('')).not.toBe('bun');
    expect(q.steps[2].finds[0]).toMatchObject({ id: 'q#room.hat', kind: 'real', stage: 1 });
    expect(q.steps[2].finds[0].words.map((w) => w.word)).toEqual(['The', 'hat', 'is', 'in', 'the', 'box']);
    expect(q.steps[3]).toMatchObject({ id: 'q#use', stage: 1 });
    expect(q.steps[6].choiceWords.map((ws) => ws[0].word)).toEqual(['bun', 'bug']);
  });

  it('every readable string is tagged: a clue, a spelled word or a code note above the zone fails', () => {
    expect(errs(esc([{ ...S.explore, finds: [{ ...S.explore.finds[0], text: 'The hat is in the shop.', focus: undefined }] }])))
      .toMatch(/"shop".*\[in steps\[0\]\.finds\[0\]\.text\]/);
    expect(errs(esc([{ ...S.spell, text: 'the ___ hut', answer: 'drum' }]))).toMatch(/"drum".*steps\[0\]\.answer/);
    expect(errs(esc([{ ...S.code, text: 'a ship, a pan' }]))).toMatch(/"ship"/);
    expect(errs(esc([S.explore, { ...S.use, text: 'Put the hat on the cat.' }]))).toMatch(/"Put"/);
  });

  it('hotspots must exist in the room, and the room and its art must exist', () => {
    expect(errs(esc([{ ...S.explore, finds: [{ ...S.explore.finds[0], at: 'oven' }] }]))).toMatch(/finds\[0\]\.at "oven" is not a hotspot/);
    expect(errs(esc([S.explore, { ...S.use, at: 'oven' }]))).toMatch(/steps\[1\]\.at "oven" is not a hotspot/);
    expect(errs(esc([{ ...S.follow, taps: ['pot', 'sofa'] }]))).toMatch(/taps\[1\] "sofa" is not a hotspot/);
    expect(errs(esc([{ ...S.explore, room: 'barn' }]))).toMatch(/room must name one of the quest's rooms/);
    expect(errs(esc([S.explore], { rooms: { shop: { ...rooms.shop, art: 'no-such-art' } } }))).toMatch(/art must name an image/);
    expect(errs(esc([S.explore], { rooms: { shop: { ...rooms.shop, hotspots: [...rooms.shop.hotspots, { id: 'pot', pic: 'pot', x: 1, y: 1, name: 'x' }] } } })))
      .toMatch(/hotspot ids must be distinct.*needs pic/s);
  });

  it('a thing is used only once she holds it, and gives names a real thing', () => {
    expect(errs(esc([S.use]))).toMatch(/steps\[0\]\.thing "hat" is not in her bag yet/);
    expect(errs(esc([S.explore, S.use, { ...S.use, id: 'again' }]))).toMatch(/steps\[2\]\.thing "hat" is not in her bag yet/);
    expect(errs(esc([{ ...S.code, gives: 'cake' }]))).toMatch(/gives "cake" is not one of the quest's things/);
    expect(errs(esc([S.explore, { ...S.use, thing: 'sock' }]))).toMatch(/thing "sock" is not one of the quest's things/);
  });

  it('checks each escape step’s own fields', () => {
    expect(errs(esc([{ ...S.spell, text: 'the bun hut' }]))).toMatch(/exactly one ___ gap/);
    expect(errs(esc([{ ...S.pass, answer: 'rug' }]))).toMatch(/answer must be one of choices/);
    expect(errs(esc([{ ...S.pass, mode: 'riddle' }]))).toMatch(/mode must be spell\|password/);
    expect(errs(esc([{ ...S.code, order: ['☕'] }]))).toMatch(/order must be 2-4 distinct emoji/);
    expect(errs(esc([{ ...S.code, pictures: ['☕', '🍳'] }]))).toMatch(/pictures, when given/);
    expect(errs(esc([{ ...S.explore, finds: [{ ...S.explore.finds[0], focus: 'pan' }] }]))).toMatch(/focus, when given, must be one word of text/);
    expect(errs(esc([S.explore, { ...S.use, oops: { cat: 'x' } }]))).toMatch(/oops \(narrated\), when given, maps wrong hotspots/);
    expect(errs(esc([{ ...S.explore, finds: [S.explore.finds[0], { ...S.explore.finds[0], id: 'b' }] }]))).toMatch(/different hotspot/);
  });

  it('a show cue: a find may make its hotspot perform (fx), with or without giving a thing', () => {
    const cue = { ...S.explore, finds: [{ id: 'pot', text: 'Tap the pot.', at: 'pot', fx: 'shake' }] };
    expect(build([esc([cue])]).errors).toEqual([]);
    expect(errs(esc([{ ...cue, finds: [{ ...cue.finds[0], fx: 'explode' }] }]))).toMatch(/finds\[0\]\.fx, when given, must be one of/);
    expect(errs(esc([{ ...S.pass, lock: 'curtain' }]))).toBe('');
    expect(errs(esc([{ ...S.pass, lock: 'window' }]))).toMatch(/lock must be/);
  });

  it('things and magic-word targets may carry painted art; a quest may name its format', () => {
    expect(build([esc([S.explore], { things: { ...things, hat: { ...things.hat, art: 'prop-pot' } }, format: 'escape' })]).errors).toEqual([]);
    expect(errs(esc([S.explore], { things: { ...things, hat: { ...things.hat, art: 'prop-nothing' } } }))).toMatch(/things\.hat\.art/);
    expect(errs(esc([S.explore], { format: 'race' }))).toMatch(/format, when given, must be show\|hunt/);
    expect(errs(quest([{ ...STEPS.magic, art: 'prop-nothing' }]))).toMatch(/steps\[0\]\.art, when given/);
  });
});

describe('go, suspect and recipe steps in the content build', () => {
  const rooms = {
    hall: { art: 'room-bakery', hotspots: [
      { id: 'bowl', art: 'prop-bowl', x: 50, y: 50, name: 'the bowl' },
      { id: 'pot', pic: '🍲', x: 30, y: 50, name: 'the pot', oops: 'Clang!' },
      { id: 'cup', pic: '☕', x: 70, y: 50, name: 'the cup' },
      { id: 'cat', pic: '🐱', x: 40, y: 80, name: 'the cat' }] },
    den: { art: 'room-bedroom', hotspots: [{ id: 'bed', pic: '🛏️', x: 40, y: 80, name: 'the bed' }, { id: 'box', pic: '📦', x: 60, y: 80, name: 'the box' }] },
  };
  const things = { hat: { pic: '🎩', name: 'the hat' }, bun: { pic: '🍞', art: 'prop-buns', name: 'the bun' } };
  const way = (id, more = {}) => ({ id, pic: '🚪', name: `the ${id} door`, ...more });
  const S = {
    go: { type: 'go', id: 'hunt', legs: [
      { id: 'one', text: 'It is in the pot.', answer: 'pot', ways: [way('pot', { to: 'hall' }), way('cup', { oops: 'Not me!' })] },
      { id: 'two', text: 'Run to the bed.', answer: 'bed', ways: [way('bed', { to: 'den', dir: 'left' }), way('box', { art: 'prop-box', pic: undefined, dir: 'right' })] }] },
    suspect: { type: 'suspect', id: 'who', text: 'It is big. It is in the mud.', answer: 'pig', gives: 'hat', explain: 'The pig did it!',
      suspects: [{ id: 'pig', art: 'prop-pig', name: 'the pig' }, { id: 'cat', pic: '🐱', name: 'the cat', oops: 'Not big!' }] },
    recipe: { type: 'recipe', id: 'mix', room: 'hall', bowl: 'bowl', gives: 'bun', lines: [
      { id: 'pot', text: 'Tip in the pot.', at: 'pot', oops: { cup: 'Not the cup!' } },
      { id: 'cup', text: 'Get the cup.', at: 'cup' }] },
  };
  const q = (steps, extra = {}) => quest(steps, { rooms, things, ...extra });
  const errs = (it) => build([it]).errors.join('\n');

  it('a valid hunt, line-up and recipe build: every leg, the clue and every line get ids and tags', () => {
    const { items, errors } = build([q([STEPS.dialogue, S.go, S.suspect, S.recipe], { format: 'recipe' })]);
    expect(errors).toEqual([]);
    const it = items.find((x) => x.id === 'q');
    expect(it.steps[1].legs.map((l) => l.id)).toEqual(['q#hunt.one', 'q#hunt.two']);
    expect(it.steps[1].legs[0]).toMatchObject({ kind: 'real', stage: 1 });
    expect(it.steps[1].legs[1].words.map((w) => w.word)).toEqual(['Run', 'to', 'the', 'bed']);
    expect(it.steps[2]).toMatchObject({ id: 'q#who', kind: 'real', stage: 1 });
    expect(it.steps[3].lines.map((l) => l.id)).toEqual(['q#mix.pot', 'q#mix.cup']);
    expect(it.steps[3].lines[1].stage).toBeLessThanOrEqual(1);
  });

  it('every clue, recipe line and leg is reading: above the zone fails, naming the field', () => {
    expect(errs(q([{ ...S.suspect, text: 'It is wet and it can jump.' }]))).toMatch(/"jump".*steps\[0\]\.text/);
    expect(errs(q([{ ...S.recipe, lines: [{ ...S.recipe.lines[0], text: 'Shake in the pot.' }] }]))).toMatch(/"Shake".*steps\[0\]\.lines\[0\]\.text/);
    expect(errs(q([{ ...S.go, legs: [{ ...S.go.legs[0], text: 'It is in the shed.' }] }]))).toMatch(/"shed".*steps\[0\]\.legs\[0\]\.text/);
  });

  it('checks go fields: 1-3 legs, 2-3 ways with a picture each, an answer among them, rooms and directions that exist', () => {
    const leg = S.go.legs[0];
    expect(errs(q([{ ...S.go, legs: [] }]))).toMatch(/legs must be 1-3 legs/);
    expect(errs(q([{ ...S.go, legs: [{ ...leg, ways: [leg.ways[0]] }] }]))).toMatch(/ways must be 2-3 ways/);
    expect(errs(q([{ ...S.go, legs: [{ ...leg, answer: 'pan' }] }]))).toMatch(/legs\[0\]\.answer must be one of the ways/);
    expect(errs(q([{ ...S.go, legs: [{ ...leg, ways: [way('pot', { to: 'attic' }), leg.ways[1]] }] }]))).toMatch(/to, when given, must name one of the quest's rooms/);
    expect(errs(q([{ ...S.go, legs: [{ ...leg, ways: [leg.ways[0], { id: 'cup', name: 'x' }] }] }]))).toMatch(/needs a picture/);
    expect(errs(q([{ ...S.go, legs: [{ ...leg, ways: [way('pot', { dir: 'north' }), leg.ways[1]] }] }]))).toMatch(/dir, when given, must be left\|right\|up\|down/);
    expect(errs(q([{ ...S.go, chase: 'yes' }]))).toMatch(/chase, when given, must be true or false/);
    expect(errs(q([{ ...S.go, legs: [{ ...leg, ways: [way('pot', { dir: 'up' }), leg.ways[1]] }] }]))).toMatch(/dir must be on every way or on none/);
    expect(errs(q([{ ...S.go, legs: [leg, { ...leg }] }]))).toMatch(/legs ids must be distinct/);
  });

  it('checks suspect fields: 2-4 suspects with pictures, the answer among them, and gives a real thing', () => {
    expect(errs(q([{ ...S.suspect, suspects: [S.suspect.suspects[0]] }]))).toMatch(/suspects must be 2-4 suspects/);
    expect(errs(q([{ ...S.suspect, answer: 'fox' }]))).toMatch(/answer must be one of the suspects/);
    expect(errs(q([{ ...S.suspect, suspects: [S.suspect.suspects[0], { id: 'cat', name: 'the cat' }] }]))).toMatch(/needs pic \(an emoji\) or art/);
    expect(errs(q([{ ...S.suspect, gives: 'cake' }]))).toMatch(/gives "cake" is not one of the quest's things/);
    expect(errs(q([{ ...S.suspect, explain: '' }]))).toMatch(/explain \(narrated\), when given/);
  });

  it('checks recipe fields: a bowl in the room, 1-4 lines each using a different thing that is not the bowl', () => {
    expect(errs(q([{ ...S.recipe, bowl: 'sink' }]))).toMatch(/bowl "sink" is not a hotspot/);
    expect(errs(q([{ ...S.recipe, lines: [] }]))).toMatch(/lines must be 1-4 recipe lines/);
    expect(errs(q([{ ...S.recipe, lines: [S.recipe.lines[0], { ...S.recipe.lines[1], at: 'pot' }] }]))).toMatch(/each use a different thing/);
    expect(errs(q([{ ...S.recipe, lines: [{ ...S.recipe.lines[0], at: 'bowl' }] }]))).toMatch(/at must not be the bowl/);
    expect(errs(q([{ ...S.recipe, lines: [{ ...S.recipe.lines[0], oops: { pot: 'x' } }] }]))).toMatch(/oops \(narrated\), when given, maps wrong hotspots/);
    expect(errs(q([{ ...S.recipe, room: 'barn' }]))).toMatch(/room must name one of the quest's rooms/);
  });

  it('what a recipe, a hunt or a line-up gives goes in her bag for the steps after it', () => {
    const use = { type: 'use-item', id: 'use', room: 'hall', text: 'Pop the hat on the cat.', thing: 'hat', at: 'cat' };
    expect(build([q([S.suspect, use])]).errors).toEqual([]);
    expect(errs(q([use, S.suspect]))).toMatch(/thing "hat" is not in her bag yet/);
    const useBun = { ...use, id: 'bun', text: 'Pop the bun on the cat.', thing: 'bun' };
    expect(build([q([S.recipe, useBun])]).errors).toEqual([]);
    expect(build([q([{ ...S.go, gives: 'bun' }, useBun])]).errors).toEqual([]);
  });
});
