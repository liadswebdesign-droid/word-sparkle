import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION, createStore, memoryBackend } from './store.js';
import { createLearner } from '../engine/learner.js';
import stagesData from '../../content/stages.json';

describe('store', () => {
  it('reads and writes JSON under ws: keys, with fallbacks for missing or broken values', () => {
    const backend = memoryBackend();
    const s = createStore(backend);
    s.set('settings', { dailyLimitMin: 45 });
    expect(backend.getItem('ws:settings')).toBe('{"dailyLimitMin":45}');
    expect(s.get('settings')).toEqual({ dailyLimitMin: 45 });
    expect(s.get('nope', 7)).toBe(7);
    backend.setItem('ws:broken', '{not json');
    expect(s.get('broken', 'fb')).toBe('fb');
    expect(s.update('count', (n) => n + 1, 0)).toBe(1);
    expect(s.update('count', (n) => n + 1, 0)).toBe(2);
  });

  it('keeps each girl\'s data apart and deletes only hers', () => {
    const backend = memoryBackend();
    const s = createStore(backend);
    const a = s.profileStore('a');
    const b = s.profileStore('b');
    a.set('sparkles', 5);
    b.set('sparkles', 9);
    a.set('recipe', { v: 2 });
    expect(backend.getItem('ws:profile:a:sparkles')).toBe('5');
    expect(a.get('sparkles')).toBe(5);
    expect(b.get('sparkles')).toBe(9);
    s.removeProfileData('a');
    expect(a.get('sparkles', 0)).toBe(0);
    expect(a.get('recipe')).toBe(null);
    expect(b.get('sparkles')).toBe(9);
  });

  it('runs migrations in order, once, and stamps ws:v', () => {
    const backend = memoryBackend();
    const s = createStore(backend);
    const ran = [];
    const migrations = {
      1: () => ran.push(1),
      2: (st) => {
        ran.push(2);
        st.set('settings', { dailyLimitMin: st.get('limit', 30) });
        st.remove('limit');
      },
    };
    s.set('limit', 20); // an "old build" key
    expect(s.migrate(migrations, 2)).toBe(2);
    expect(ran).toEqual([1, 2]);
    expect(s.get('v')).toBe(2);
    expect(s.get('settings')).toEqual({ dailyLimitMin: 20 });
    expect(s.get('limit')).toBe(null);
    s.migrate(migrations, 2);
    expect(ran).toEqual([1, 2]); // nothing runs twice
    expect(createStore(memoryBackend()).migrate()).toBe(SCHEMA_VERSION);
  });

  it('v2 lifts every girl who has a level by one stage, once, and keeps her words', () => {
    const { stages } = stagesData;
    const top = stages.length - 1;
    const s = createStore(memoryBackend());
    s.set('v', 1);
    const learnerOf = (id) => createLearner({ storage: s.profileStore(id), stages });
    learnerOf('a').setStage(3);
    learnerOf('a').record('cat', { correct: true, firstTry: true, hintsUsed: 0, kind: 'real' });
    learnerOf('b').setStage(top);
    s.profileStore('c').set('sparkles', 4); // no test yet: no level to lift
    s.migrate();
    s.migrate();
    expect(learnerOf('a').getStage()).toBe(4);
    expect(learnerOf('a').rollingRate()).toBe(null); // a fresh level window
    expect(learnerOf('a').levelUps()).toEqual([{ date: expect.any(String), to: 4 }]);
    expect(s.profileStore('a').get('learner').items.cat.seen).toBe(1);
    expect(learnerOf('b').getStage()).toBe(top);
    expect(s.profileStore('c').get('learner')).toBe(null);
  });

  it('keeps working in memory when the backend throws (private mode, full quota)', () => {
    const throwing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); }, removeItem() { throw new Error('x'); }, key() { throw new Error('x'); }, length: 0 };
    const s = createStore(throwing);
    s.set('profiles', [{ id: 'a' }]);
    expect(s.get('profiles')).toEqual([{ id: 'a' }]);
  });
});
