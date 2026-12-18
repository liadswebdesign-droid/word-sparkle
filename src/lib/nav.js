// Navigation: the context every screen uses, the stack reducer and the registry builder. The registry itself is
// built in lib/screens.js (imported by App.jsx only), so screens never import the glob that imports them.
//
// ADDING A SCREEN = ONE NEW FILE in src/screens/, nothing else. The file exports:
//   export const meta = { id: 'closet', needsProfile: true, safeForUpdate: false };
//   export default function Closet({ params }) { const nav = useNav(); ... }
// meta fields:
//   id             unique screen id used by navigate()
//   needsProfile   needs a chosen girl (nav.profileId); without one the app shows 'profiles' instead. Such screens
//                  count toward her daily limit, unless `timed: false` (Rest).
//   timed          default = needsProfile; false = never counts play time
//   needsParent    shown only after the parent PIN (App puts the PIN pad in front of it)
//   safeForUpdate  a waiting app update may reload the page while this screen shows (no work in progress)
//
// useNav() gives every screen:
//   navigate(id, params?)  push a screen; params.profileId (if given) also chooses the girl
//   back()                 pop one screen (never below the first)
//   reset(id, params?)     replace the whole stack (Rest, start flow)
//   replace(id, params?)   swap the top screen (with the one under it, when that is the same screen)
//   hasScreen(id)          true when a screen with that id exists (Hub uses it for phone/closet)
//   profileId              the girl playing, or null
//   params                 the top screen's params
//   depth                  how many screens are on the stack (1 = nothing to go back to)
//   timer                  {beginItem, endItem, canStartNewItem} from lib/useDailyTimer.js
import { createContext } from 'preact';
import { useContext } from 'preact/hooks';

/** Builds {id: {id, needsProfile, needsParent, timed, safeForUpdate, Component}} from import.meta.glob modules. */
export function buildRegistry(modules) {
  const reg = {};
  for (const [path, mod] of Object.entries(modules)) {
    const meta = mod.meta;
    if (!meta || typeof meta.id !== 'string' || typeof mod.default !== 'function') {
      throw new Error(`${path}: a screen exports \`meta = { id }\` and a default component`);
    }
    if (reg[meta.id]) throw new Error(`${path}: screen id "${meta.id}" is already used`);
    const needsProfile = !!meta.needsProfile;
    reg[meta.id] = {
      id: meta.id,
      needsProfile,
      needsParent: !!meta.needsParent,
      timed: meta.timed ?? needsProfile,
      safeForUpdate: !!meta.safeForUpdate,
      Component: mod.default,
    };
  }
  return reg;
}

export const NavContext = createContext(null);
export const useNav = () => useContext(NavContext);

// ---- the stack, as pure functions (App holds it in state) ---------------------------------------------------------
// state = {stack: [{id, params}], profileId}
const entry = (id, params) => ({ id, params: params || {} });
const withProfile = (state, params) => (params && 'profileId' in params ? params.profileId ?? null : state.profileId);

export function navReducer(state, action) {
  const { type, id, params } = action;
  if (type === 'navigate') return { stack: [...state.stack, entry(id, params)], profileId: withProfile(state, params) };
  if (type === 'replace') {
    const under = state.stack.slice(0, -1);
    if (under.at(-1)?.id === id) under.pop(); // map, adventure, and the map again: two maps would make her first Back look dead
    return { stack: [...under, entry(id, params)], profileId: withProfile(state, params) };
  }
  if (type === 'reset') return { stack: [entry(id, params)], profileId: withProfile(state, params) };
  if (type === 'back') return state.stack.length > 1 ? { ...state, stack: state.stack.slice(0, -1) } : state;
  return state;
}
