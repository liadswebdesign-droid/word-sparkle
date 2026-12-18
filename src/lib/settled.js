// The second half of a double tap. A celebration opens where the Next button just was, so a quick second tap would close it
// before she has seen it: its button listens only once the screen has been there for a moment.
import { useRef } from 'preact/hooks';

export const SETTLE_MS = 700;

/** settled(fn) -> a click handler that does nothing in the first SETTLE_MS after the component opened. */
export function useSettled() {
  const opened = useRef(performance.now());
  return (fn) => () => { if (performance.now() - opened.current >= SETTLE_MS) fn(); };
}
