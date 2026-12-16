// Wires engine/timer.js to the page for the girl who is playing. App.jsx runs it while a timed screen is on top
// (meta.needsProfile and not meta.timed === false). Screens reach the item hooks through useNav().timer:
//
//   const { timer } = useNav();
//   if (!timer.canStartNewItem()) ...   // before offering the next reading item
//   timer.beginItem();                  // she starts reading a word / sentence / quest step
//   timer.endItem();                    // it is finished; if the limit came meanwhile, Rest opens now
//
// So a reading item is never cut off: at the limit, Rest opens at once only when no item is in progress.
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { createTimer } from '../engine/timer.js';
import { createHistory } from '../engine/history.js';
import { profileStore } from './store.js';
import { dailyLimitMin } from './settings.js';

const TICK_MS = 1000;
const INPUT_EVENTS = ['pointerdown', 'keydown', 'wheel'];

/** A timer object for any girl; cheap, state lives in storage. Used for grown-ups' views and extensions. */
export const timerFor = (profileId) => createTimer({ limitMin: () => dailyLimitMin(), storage: profileStore(profileId) });

/** Today's numbers for the parent screen: {usedMin, limitMin, leftMin}. */
export function timeToday(profileId) {
  const t = timerFor(profileId);
  return { usedMin: t.minutesUsed(), limitMin: t.limitToday(), leftMin: t.minutesLeft() };
}
export const extendToday = (profileId, min) => timerFor(profileId).extend(min);
export const hasTimeToday = (profileId) => timerFor(profileId).canStartNewItem();

/**
 * @param {string|null} profileId the girl playing, or null when no timed screen is showing (the timer then stops)
 * @param {{onWarn: () => void, onRest: () => void}} handlers
 * @returns {{beginItem(): void, endItem(): void, canStartNewItem(): boolean}}
 */
export function useDailyTimer(profileId, handlers) {
  const h = useRef(handlers);
  h.current = handlers;
  const item = useRef({ active: false, restPending: false });

  useEffect(() => {
    item.current = { active: false, restPending: false };
    if (!profileId) return undefined;
    // The live timer also feeds her daily record (minutes for the parent charts), the same stretch it counts for the limit.
    const storage = profileStore(profileId);
    const timer = createTimer({
      limitMin: () => dailyLimitMin(), storage,
      onActive: (ms, t) => createHistory({ storage, now: () => t }).addMinutes(ms / 60000),
    });
    const off = timer.onEvent(({ type }) => {
      if (type === 'warn25') h.current.onWarn?.();
      if (type === 'limit') {
        if (item.current.active) item.current.restPending = true;
        else h.current.onRest?.();
      }
    });
    timer.startSession();
    const onInput = () => timer.activity();
    const onVis = () => timer.setVisible(document.visibilityState === 'visible');
    INPUT_EVENTS.forEach((e) => window.addEventListener(e, onInput, { passive: true, capture: true }));
    document.addEventListener('visibilitychange', onVis);
    const id = setInterval(() => timer.tick(), TICK_MS);
    return () => {
      clearInterval(id);
      INPUT_EVENTS.forEach((e) => window.removeEventListener(e, onInput, { capture: true }));
      document.removeEventListener('visibilitychange', onVis);
      timer.endSession();
      off();
    };
  }, [profileId]);

  return useMemo(
    () => ({
      beginItem() {
        item.current.active = true;
      },
      endItem() {
        const was = item.current;
        item.current = { active: false, restPending: false };
        if (was.restPending) h.current.onRest?.();
      },
      canStartNewItem: () => (profileId ? timerFor(profileId).canStartNewItem() : true),
    }),
    [profileId],
  );
}
