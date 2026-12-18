import { describe, it, expect } from 'vitest';
import { PLACES, placeStates, questRows, stepsDone, questsOfZone } from './places.js';
import { PLAYABLE } from './session.js';
import { isTyped, TYPED_GAMES } from './typed.js';
import content from '../gen/content.json';
import stagesData from '../../content/stages.json';

const quests = content.items.filter((it) => it.game === 'quest');
const names = stagesData.stages.map((s) => s.name);

describe('places', () => {
  it('every place has new games at her stage, whatever her stage is', () => {
    for (const { stage } of stagesData.stages) {
      for (const p of PLACES) {
        const here = content.items.filter((it) => !it.placement && it.stage === stage && p.games.includes(it.game));
        expect(here.length, `${p.art} at stage ${stage}`).toBeGreaterThanOrEqual(10);
      }
    }
    for (const p of PLACES) expect(p.games.every((g) => PLAYABLE.includes(g))).toBe(true);
  });

  it('no place has only tapping games, and she can type in each of them from stage 1 up', () => {
    for (const p of PLACES) {
      expect(p.games.some((g) => TYPED_GAMES.includes(g)), p.art).toBe(true);
      for (const { stage } of stagesData.stages.slice(1)) {
        const typed = content.items.filter((it) => it.stage <= stage && p.games.includes(it.game) && isTyped(it));
        expect(typed.length, `${p.art} at stage ${stage}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('one place per zone 0-5, each on the map art with a clue', () => {
    expect(PLACES.map((p) => p.zone)).toEqual([0, 1, 2, 3, 4, 5]);
    for (const p of PLACES) {
      expect(p.x).toBeGreaterThan(5);
      expect(p.x).toBeLessThan(95);
      expect(p.y).toBeGreaterThan(5);
      expect(p.y).toBeLessThan(95);
      expect(p.clue).toMatch(/\S/);
      expect(p.clue).not.toMatch(/lock/i);
    }
  });

  it('stories show only at or below her stage; a place without them still has its games and its clue', () => {
    const st = placeStates({ stage: 1, quests, stageNames: names });
    expect(st.map((p) => p.stories)).toEqual([true, true, false, false, false, false]);
    expect(st[1].name).toBe('CVC Cove');
    for (const p of st.filter((x) => !x.stories)) {
      expect(p.quests).toEqual([]);
      expect(p.isNew).toBe(false);
      expect(p.games.length).toBeGreaterThan(0);
    }
    expect(placeStates({ stage: 5, quests }).every((p) => p.stories)).toBe(true);
    expect(placeStates({ stage: 0, quests }).filter((p) => p.stories).map((p) => p.zone)).toEqual([0]);
  });

  it('no place offers a story above her stage', () => {
    for (let stage = 0; stage <= 5; stage++) {
      for (const p of placeStates({ stage, quests })) {
        for (const q of p.quests) expect(quests.find((x) => x.id === q.id).stage).toBeLessThanOrEqual(stage);
      }
    }
  });

  it('a story she has begun stays open when her stage goes back below it; the others wait again', () => {
    const [one, two] = questsOfZone(quests, 5);
    const at = (runs) => placeStates({ stage: 4, quests, runs })[5];
    expect(at({ [one.id]: { step: 0, part: 0, finished: false } })).toMatchObject({ stories: false, quests: [] });
    for (const run of [{ step: 2 }, { step: 0, part: 1 }, { step: 0, finished: true }]) {
      expect(at({ [two.id]: run }).stories).toBe(true);
      expect(at({ [two.id]: run }).quests.map((q) => q.id)).toEqual([two.id]);
    }
  });

  it('NEW shows while a place has a story she has not finished', () => {
    const z1 = questsOfZone(quests, 1);
    expect(z1.length).toBe(2);
    const half = { [z1[0].id]: { step: 99, finished: true } };
    expect(placeStates({ stage: 1, quests, runs: half })[1].isNew).toBe(true);
    const all = { [z1[0].id]: { finished: true }, [z1[1].id]: { finished: true, step: 2 } };
    const p = placeStates({ stage: 1, quests, runs: all })[1];
    expect(p.isNew).toBe(false);
    expect(p.quests.every((q) => q.finished && q.done === q.total)).toBe(true);
  });

  it('stepsDone: a finished quest stays full through a replay; an unfinished one shows its step', () => {
    expect(stepsDone({ step: 3, finished: false }, 8)).toBe(3);
    expect(stepsDone({ step: 1, finished: true }, 8)).toBe(8);
    expect(stepsDone(undefined, 8)).toBe(0);
    expect(stepsDone({ step: 40 }, 8)).toBe(8);
  });

  it('questRows: the phone list holds only the stories ready for her', () => {
    const rows = questRows({ quests, stage: 1, runs: {} });
    expect(rows.map((r) => r.id)).toEqual(quests.filter((q) => q.zone <= 1).map((q) => q.id));
    for (const r of rows) expect(r).toEqual({ id: r.id, title: expect.any(String), done: 0, total: expect.any(Number) });
  });
});
