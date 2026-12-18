// Her buttons: left and right under the left thumb, jump under the right one (in the sky the whole screen lifts her). They
// answer at pointerdown, every finger by itself, and a thumb may slide from left to right without lifting. They write
// into one `input` object that world.js reads each frame: no state, no render while she runs.
//
//   <Controls input={input} flying away />    away: a panel or a scene change, the buttons rest; a finger that still holds
//                                             left or right when they wake goes on running, without a new press
import { useEffect, useRef } from 'preact/hooks';

/** One input for the life of a scene. presses counts the jump presses, so that a tap shorter than a frame still jumps. */
export const newInput = () => ({ left: false, right: false, jump: false, presses: 0 });

const KEYS = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ' ': 'jump', ArrowUp: 'jump', w: 'jump', W: 'jump' };

const Arrow = ({ turn }) => (
  <svg width="62" height="62" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style={{ rotate: `${turn}deg` }}><path d="M11 6l11 10-11 10" /></svg>
);

export function Controls({ input, flying, away }) {
  const root = useRef(null);
  const pads = useRef({});
  const rest = useRef(away);
  rest.current = away;
  const sky = useRef(flying);
  sky.current = flying;
  const turn = useRef(() => {}); // the buttons go to rest, or wake

  useEffect(() => {
    const fingers = new Map(); // pointer id -> 'left' | 'right' | 'jump'
    const keys = new Set();
    const apply = () => {
      const on = { left: keys.has('left'), right: keys.has('right'), jump: keys.has('jump') };
      for (const b of fingers.values()) on[b] = true;
      if (rest.current) on.left = on.right = on.jump = false;
      if (on.jump && !input.jump) input.presses++;
      for (const b of ['left', 'right', 'jump']) {
        if (input[b] === on[b]) continue;
        input[b] = on[b];
        pads.current[b]?.classList.toggle('is-down', on[b]);
      }
    };
    turn.current = () => {
      if (rest.current) keys.clear();
      else if (!sky.current) for (const [id, b] of fingers) if (b === 'jump') fingers.delete(id); // no jump she did not press
      apply();
    };
    /** Which button a finger means: the area around a pad belongs to it, so a small thumb never misses. */
    const meant = (x, y) => {
      const { innerWidth: vw, innerHeight: vh } = window;
      if (sky.current) return 'jump';
      if (x > vw / 2) return y > vh * 0.3 ? 'jump' : null;
      if (y < vh * 0.45) return null;
      const r = pads.current.right?.getBoundingClientRect();
      const l = pads.current.left?.getBoundingClientRect();
      if (!r || !l || x > r.right + 90) return null;
      return x < (l.right + r.left) / 2 ? 'left' : 'right';
    };
    const down = (e) => {
      if (e.button > 0 || e.target.closest?.('.round-btn, .adv-panel')) return;
      const b = meant(e.clientX, e.clientY);
      if (!b) return;
      fingers.set(e.pointerId, b);
      apply();
    };
    const move = (e) => {
      const had = fingers.get(e.pointerId);
      if (!had || had === 'jump') return;
      const b = meant(e.clientX, e.clientY);
      if (!b || b === 'jump' || b === had) return; // a thumb that slides off keeps its way
      fingers.set(e.pointerId, b);
      apply();
    };
    const up = (e) => { if (fingers.delete(e.pointerId)) apply(); };
    const key = (e) => {
      const b = KEYS[e.key];
      if (!b || rest.current || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault(); // Space must not press the button that has the focus
      if (e.repeat) return;
      keys.add(b);
      apply();
    };
    const keyUp = (e) => { if (keys.delete(KEYS[e.key])) apply(); };
    const gone = () => { fingers.clear(); keys.clear(); apply(); };
    const stop = (e) => e.preventDefault(); // no scroll, no zoom, no long-press menu on the world
    const area = root.current.parentNode;
    area.addEventListener('pointerdown', down);
    area.addEventListener('touchmove', stop, { passive: false });
    area.addEventListener('contextmenu', stop);
    const on = [['pointermove', move], ['pointerup', up], ['pointercancel', up], ['keydown', key], ['keyup', keyUp], ['blur', gone]];
    for (const [n, f] of on) window.addEventListener(n, f);
    document.addEventListener('visibilitychange', gone);
    return () => {
      area.removeEventListener('pointerdown', down);
      area.removeEventListener('touchmove', stop);
      area.removeEventListener('contextmenu', stop);
      for (const [n, f] of on) window.removeEventListener(n, f);
      document.removeEventListener('visibilitychange', gone);
      gone();
    };
  }, [input]);
  useEffect(() => turn.current(), [away]);

  const pad = (name, label, turn) => <span ref={(el) => { pads.current[name] = el; }} class="adv-key" data-pad={name} role="button" aria-label={label}><Arrow turn={turn} /></span>;
  return (
    <div ref={root} class="adv-controls">
      {!flying && <div class={`adv-pad is-left ${away ? 'is-away' : ''}`}>{pad('left', 'Go left', 180)}{pad('right', 'Go right', 0)}</div>}
      <div class={`adv-pad is-right ${away ? 'is-away' : ''}`}>{pad('jump', flying ? 'Fly up' : 'Jump', -90)}</div>
    </div>
  );
}
