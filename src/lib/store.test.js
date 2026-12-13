import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION, createStore, memoryBackend } from './store.js';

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

  it('keeps working in memory when the backend throws (private mode, full quota)', () => {
    const throwing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); }, removeItem() { throw new Error('x'); }, key() { throw new Error('x'); }, length: 0 };
    const s = createStore(throwing);
    s.set('profiles', [{ id: 'a' }]);
    expect(s.get('profiles')).toEqual([{ id: 'a' }]);
  });
});
