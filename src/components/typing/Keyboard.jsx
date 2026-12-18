// The app's own letter keyboard. Never an <input>: the tablet's keyboard would open and its suggestions give the answer.
//   - a key counts at pointerdown, every finger by itself, so quick typing with two thumbs loses nothing;
//   - but a new keyboard is deaf for a moment: the second tap of a hasty double tap on Next is not her first letter;
//   - the gaps between the keys belong to the nearest key (styles/typing.css);
//   - an apostrophe only when the answer has one;
//   - on a laptop the real keys work too: letters, Backspace, Enter.
import { useEffect, useRef } from 'preact/hooks';
import '../../styles/typing.css';

const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
export const QUIET_MS = 400; // the second tap of a double tap comes sooner, her first letter later
const DOWN_MS = 130; // how long a key looks pressed: a quick tap is shorter than one frame

/** A key that answers at once. onClick only serves a click nobody's finger made (a screen reader): its detail is 0. */
function Key({ act, awake, class: cls = '', children, ...rest }) {
  const down = (e) => {
    if (!awake()) return;
    const el = e.currentTarget;
    el.dataset.down = '';
    clearTimeout(el.upTimer);
    el.upTimer = setTimeout(() => delete el.dataset.down, DOWN_MS);
    act();
  };
  return (
    <button
      type="button" tabIndex={-1} class={`typing-key ${cls}`} {...rest}
      onPointerDown={(e) => e.button === 0 && down(e)}
      onMouseDown={(e) => e.preventDefault()} // no focus: Space or Enter on the real keyboard must not press it again
      onClick={(e) => e.detail === 0 && down(e)}
    >
      {children}
    </button>
  );
}

/** t: useTyping()'s result. waiting: the world is reacting (the gag, the party), the keys rest. */
export function Keyboard({ t, waiting = false }) {
  const latest = useRef(t);
  latest.current = t;
  const born = useRef(performance.now());
  const awake = () => performance.now() - born.current >= QUIET_MS;
  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = latest.current;
      const ch = e.key.length === 1 ? e.key.toLowerCase().replace('’', "'") : e.key;
      if (/^[a-z]$/.test(ch) || (ch === "'" && k.apostrophe)) e.repeat || k.press(ch);
      else if (ch === 'Backspace') k.erase();
      else if (ch === 'Enter') e.repeat || k.check();
      else return;
      e.preventDefault(); // Enter must not click a focused button too, and ' must not open a browser's quick find
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div class={`typing-keys ${waiting ? 'is-waiting' : ''}`} role="group" aria-label="Letter keys">
      <div class="typing-letters">
        {ROWS.map((row, r) => (
          <div key={row} class="typing-row">
            {[...row, ...(r === 1 && t.apostrophe ? ["'"] : [])].map((ch) => (
              <Key key={ch} awake={awake} act={() => latest.current.press(ch)} data-key={ch} aria-label={ch === "'" ? 'apostrophe' : ch}>{ch}</Key>
            ))}
          </div>
        ))}
      </div>
      <div class="typing-side">
        <Key awake={awake} act={() => latest.current.erase()} class="typing-erase" data-key="erase" aria-label="Erase">
          <svg width="44" height="36" viewBox="0 0 44 36" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M15 4h22a4 4 0 0 1 4 4v20a4 4 0 0 1-4 4H15L3 18z" /><path d="M21 12l11 12M32 12L21 24" />
          </svg>
        </Key>
        <Key awake={awake} act={() => latest.current.check()} class="typing-check" data-key="check" data-ready={t.ready || undefined} aria-label="Check it">
          <svg width="64" height="64" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M6 17l7 7L26 9" />
          </svg>
        </Key>
      </div>
    </div>
  );
}
