import { describe, expect, it } from 'vitest';
import { buildRegistry, navReducer } from './nav.js';
import { SCREENS } from './screens.js';

const C = () => null;

describe('navigation', () => {
  it('registers every screen file by its meta.id, so a new screen needs only its own file', () => {
    const reg = buildRegistry({
      './screens/Hub.jsx': { meta: { id: 'hub', needsProfile: true, safeForUpdate: true }, default: C },
      './screens/Rest.jsx': { meta: { id: 'rest', needsProfile: true, timed: false }, default: C },
      './screens/Parent.jsx': { meta: { id: 'parent', needsParent: true }, default: C },
    });
    expect(reg.hub).toMatchObject({ needsProfile: true, timed: true, safeForUpdate: true, needsParent: false });
    expect(reg.rest).toMatchObject({ needsProfile: true, timed: false, safeForUpdate: false });
    expect(reg.parent).toMatchObject({ needsParent: true, timed: false });
    expect(() => buildRegistry({ './a.jsx': { default: C } })).toThrow(/meta/);
    expect(() => buildRegistry({ './a.jsx': { meta: { id: 'x' }, default: C }, './b.jsx': { meta: { id: 'x' }, default: C } })).toThrow(/already/);
  });

  it('the real screens folder has the frame screens', () => {
    for (const id of ['title', 'profiles', 'parent-gate', 'parent', 'add-player', 'hub', 'rest']) expect(SCREENS[id]).toBeTruthy();
    expect(SCREENS.profiles.safeForUpdate && SCREENS.hub.safeForUpdate && SCREENS.rest.safeForUpdate).toBe(true);
    expect(SCREENS.parent.needsParent && SCREENS['add-player'].needsParent).toBe(true);
  });

  it('navigate / back / reset / replace, with params.profileId choosing the girl', () => {
    let s = { stack: [{ id: 'profiles', params: {} }], profileId: null };
    s = navReducer(s, { type: 'navigate', id: 'hub', params: { profileId: 'a' } });
    expect(s.profileId).toBe('a');
    s = navReducer(s, { type: 'navigate', id: 'closet' });
    expect(s.stack.map((e) => e.id)).toEqual(['profiles', 'hub', 'closet']);
    expect(s.profileId).toBe('a');
    s = navReducer(s, { type: 'back' });
    s = navReducer(s, { type: 'replace', id: 'phone' });
    expect(s.stack.map((e) => e.id)).toEqual(['profiles', 'phone']);
    s = navReducer(s, { type: 'reset', id: 'profiles', params: { profileId: null } });
    expect(s).toEqual({ stack: [{ id: 'profiles', params: { profileId: null } }], profileId: null });
    expect(navReducer(s, { type: 'back' })).toBe(s); // never below the first screen
  });

  it('replace never puts the same screen twice in a row: one Back on the map is enough after the adventure', () => {
    const over = { stack: ['profiles', 'hub', 'map', 'adventure'].map((id) => ({ id, params: {} })), profileId: 'a' };
    const s = navReducer(over, { type: 'replace', id: 'map' });
    expect(s.stack.map((e) => e.id)).toEqual(['profiles', 'hub', 'map']);
    expect(navReducer(s, { type: 'back' }).stack.at(-1).id).toBe('hub');
  });
});
