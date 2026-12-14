import { describe, it, expect } from 'vitest';
import { PLACES, placeStates, questRows, stepsDone, questsOfZone } from './places.js';
import content from '../gen/content.json';
import stagesData from '../../content/stages.json';

const quests = content.items.filter((it) => it.game === 'quest');
const names = stagesData.stages.map((s) => s.name);

describe('places', () => {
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

  it('opens a place only at or below her stage; locked places list no quests', () => {
    const st = placeStates({ stage: 1, quests, stageNames: names });
    expect(st.map((p) => p.open)).toEqual([true, true, false, false, false, false]);
    expect(st[1].name).toBe('CVC Cove');
    for (const p of st.filter((x) => !x.open)) {
      expect(p.quests).toEqual([]);
      expect(p.isNew).toBe(false);
    }
    expect(placeStates({ stage: 5, quests }).every((p) => p.open)).toBe(true);
    expect(placeStates({ stage: 0, quests }).filter((p) => p.open).map((p) => p.zone)).toEqual([0]);
  });

  it('no open place offers a quest above her stage', () => {
    for (let stage = 0; stage <= 5; stage++) {
      for (const p of placeStates({ stage, quests })) {
        for (const q of p.quests) expect(quests.find((x) => x.id === q.id).stage).toBeLessThanOrEqual(stage);
      }
    }
  });

  it('NEW shows while an open place has a quest she has not finished', () => {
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

  it('questRows: the phone list holds the open places’ quests only', () => {
    const rows = questRows({ quests, stage: 1, runs: {} });
    expect(rows.map((r) => r.id)).toEqual(quests.filter((q) => q.zone <= 1).map((q) => q.id));
    for (const r of rows) expect(r).toEqual({ id: r.id, title: expect.any(String), done: 0, total: expect.any(Number) });
  });
});
