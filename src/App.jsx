// The app shell: holds the screen stack, renders the top screen from the registry (lib/screens.js), and applies the
// rules every screen relies on. Screens are added by creating a file in src/screens/ (see lib/nav.js); nothing here
// changes for a new screen.
//   - needsProfile screens without a chosen girl show Profiles instead.
//   - needsParent screens show the PIN pad first; the unlock lasts while the parent stays on needsParent screens.
//   - timed screens run her daily timer; the companion warns at limit-5 and Rest opens at the limit once the item in
//     progress ends (lib/useDailyTimer.js).
//   - a waiting app update reloads only on a safeForUpdate screen (lib/swUpdate.js).
import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'preact/hooks';
import { NavContext, navReducer } from './lib/nav.js';
import { SCREENS, hasScreen } from './lib/screens.js';
import { getProfile } from './lib/profiles.js';
import { useDailyTimer } from './lib/useDailyTimer.js';
import { setSafeToReload } from './lib/swUpdate.js';
import { musicScreen } from './lib/music.js';
import { PinFlow } from './screens/ParentGate.jsx';
import { CompanionNote } from './components/CompanionNote.jsx';

const START = { stack: [{ id: 'title', params: {} }], profileId: null };

export function App({ initial }) {
  const [state, dispatch] = useReducer(navReducer, initial || START);
  const [parentUnlocked, setParentUnlocked] = useState(!!initial?.parentUnlocked); // dev seed only
  const [warnKey, setWarnKey] = useState(0);

  const top = state.stack[state.stack.length - 1];
  const profileId = state.profileId && getProfile(state.profileId) ? state.profileId : null;
  let screen = SCREENS[top.id] || SCREENS.profiles;
  if (screen.needsProfile && !profileId) screen = SCREENS.profiles;

  const timer = useDailyTimer(screen.timed ? profileId : null, {
    onWarn: () => setWarnKey((k) => k + 1),
    onRest: () => dispatch({ type: 'reset', id: 'rest', params: { profileId } }),
  });

  const nav = useMemo(
    () => ({
      navigate: (id, params) => dispatch({ type: 'navigate', id, params }),
      replace: (id, params) => dispatch({ type: 'replace', id, params }),
      reset: (id, params) => dispatch({ type: 'reset', id, params }),
      back: () => dispatch({ type: 'back' }),
      hasScreen,
      profileId,
      params: top.params,
      depth: state.stack.length,
      screenId: screen.id,
      timer,
    }),
    [state, profileId, screen, timer],
  );

  // On every screen change: no item survives a screen change (a pending Rest opens now), the parent unlock ends when
  // the parent leaves the grown-up screens, and the update guard learns whether a reload is safe here.
  // endItem must be a LAYOUT effect: it has to run before the new screen's own (passive) effect begins its first item.
  // As a passive effect it ran after Play's mount effect and wiped the item Play had just begun, so a limit reached
  // mid-item opened Rest at once instead of after the item.
  const lastTop = useRef(top);
  useLayoutEffect(() => {
    if (lastTop.current !== top) timer.endItem();
    lastTop.current = top;
  }, [top]);
  useEffect(() => {
    if (!screen.needsParent) setParentUnlocked(false);
    setSafeToReload(screen.safeForUpdate);
    if (!screen.timed) setWarnKey(0); // the heads-up belongs to the play it warned about; it never comes back on the next screen
  }, [top, screen]);

  useEffect(() => musicScreen(screen.id), [screen.id]); // background music follows the screen (lib/music.js)

  const Screen = screen.Component;
  const locked = screen.needsParent && !parentUnlocked;
  return (
    <NavContext.Provider value={nav}>
      {locked ? (
        <PinFlow onDone={() => setParentUnlocked(true)} onCancel={nav.back} />
      ) : (
        <Screen key={`${screen.id}:${state.stack.length}`} params={top.params} />
      )}
      {warnKey > 0 && screen.timed && <CompanionNote key={warnKey} onDone={() => setWarnKey(0)} />}
    </NavContext.Provider>
  );
}
