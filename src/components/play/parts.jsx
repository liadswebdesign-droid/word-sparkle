// Pieces the word games share: a letter tile that can be tapped or dragged, the tray under the game, icons.
import { useRef } from 'preact/hooks';
import { play } from '../../lib/sfx.js';

const SLOP = 8; // a finger may wander this far and it is still a tap
const REACH = 52; // a tile let go this near a small target still lands in it
const DRIFT_MS = 240;

/** The [data-drop] a point is over, or the nearest small one within reach: { el, id } | null. */
function targetAt(x, y) {
  let best = null;
  for (const el of document.querySelectorAll('[data-drop]')) {
    const b = el.getBoundingClientRect();
    const small = b.width < 140;
    const inside = x >= b.left && x <= b.right && y >= b.top && y <= b.bottom;
    if (!inside && !small) continue;
    const far = small ? Math.hypot(x - (b.left + b.width / 2), y - (b.top + b.height / 2)) : 1000;
    if ((inside || far <= REACH) && (!best || far < best.far)) best = { el, id: el.dataset.drop, far };
  }
  return best;
}

/**
 * Tap or drag, finger or mouse, on any number of tiles:
 *   const bind = useDrag({ on: r.mine, tap: (id) => ..., drop: (id, target, x) => true });
 *   <Tile t="sh" {...bind(id)} />        <div data-drop="c24" />
 * tap(id): a press that did not travel (or the keyboard). drop(id, target, x): let go over a [data-drop]; return false to
 * refuse. A tile that is refused, or let go over nothing, drifts back to where it was.
 */
export function useDrag({ on, tap, drop }) {
  const now = useRef(null);
  now.current = { on, tap, drop };
  const drag = useRef(null);

  const hover = (d, el) => {
    if (d.over === el) return;
    if (d.over) delete d.over.dataset.over;
    d.over = el;
    if (el) el.dataset.over = '1';
  };
  const settle = (d) => {
    hover(d, null);
    delete d.el.dataset.drag;
    d.el.style.translate = '';
  };
  const drift = (d) => {
    hover(d, null);
    d.el.dataset.drag = 'back';
    d.el.style.translate = '0px 0px';
    setTimeout(() => { if (d.el.dataset.drag === 'back') settle(d); }, DRIFT_MS);
  };

  return (id) => ({
    'data-tile': id,
    onPointerDown: (e) => {
      if (!now.current.on || drag.current || e.button > 0) return;
      const el = e.currentTarget;
      drag.current = { id, el, pointer: e.pointerId, x: e.clientX, y: e.clientY, moved: false, over: null };
      try { el.setPointerCapture(e.pointerId); } catch { /* the press already ended */ }
    },
    onPointerMove: (e) => {
      const d = drag.current;
      if (!d || e.pointerId !== d.pointer) return;
      const [dx, dy] = [e.clientX - d.x, e.clientY - d.y];
      if (!d.moved && Math.hypot(dx, dy) < SLOP) return;
      if (!d.moved) play('tap');
      d.moved = true;
      d.el.dataset.drag = 'on';
      d.el.style.translate = `${dx}px ${dy}px`;
      hover(d, targetAt(e.clientX, e.clientY)?.el ?? null);
    },
    onPointerUp: (e) => {
      const d = drag.current;
      if (!d || e.pointerId !== d.pointer) return;
      drag.current = null;
      if (!d.moved) return now.current.tap?.(id);
      const to = targetAt(e.clientX, e.clientY);
      if (to && now.current.on && now.current.drop(id, to.id, e.clientX)) settle(d);
      else drift(d);
    },
    onPointerCancel: (e) => {
      const d = drag.current;
      if (!d || e.pointerId !== d.pointer) return;
      drag.current = null;
      drift(d);
    },
    onClick: (e) => { if (e.detail === 0 && now.current.on) now.current.tap?.(id); }, // the keyboard
  });
}

/** A letter tile. It always holds one grapheme, lower case, in the reading font. */
export function Tile({ t, class: cls = '', label = t, ...rest }) {
  return (
    <button type="button" class={`play-tile is-n${t.length} ${cls}`} aria-label={label} {...rest}>
      <span>{t}</span>
    </button>
  );
}

/** A picture from the word lists (an emoji). It always stands on something: a card, a scene. */
export const Pic = ({ pic, class: cls = '' }) => <span class={`play-pic ${cls}`} aria-hidden="true">{pic}</span>;

/** The panel under the game: a round button, her tiles, the big done button; the note about a try floats above it. */
export function Tray({ r, left, ready, onDone, children, drop = 'tray' }) {
  return (
    <div class={`play-tray ${r.mine ? '' : 'is-resting'}`} data-drop={drop}>
      {r.note && <p key={r.note.key} class="play-note" role="status">{r.note.text}</p>}
      {left}
      <div class="play-tiles">{children}</div>
      <button type="button" class={`play-done ${ready && r.mine ? 'is-ready' : ''}`} aria-label="Done" aria-disabled={!(ready && r.mine)}
        onClick={() => ready && r.mine && onDone()}>
        <PlayIcon name="check" size={42} />
      </button>
    </div>
  );
}

// 32 x 32, 4 px rounded strokes, like components/Icon.jsx
const ICONS = {
  check: <path d="M7 17l6 6L25 10" stroke-width="5" />,
  bulb: (
    <>
      <path d="M11.500 21.500c0-3-4-4.600-4-9.500a8.500 8.500 0 0 1 17 0c0 4.900-4 6.500-4 9.500z" stroke-width="3.500" />
      <path d="M12.500 26.500h7" stroke-width="3.500" />
      <path d="M16 21v-6l-2.500-2M16 15l2.500-2" stroke-width="2.500" />
    </>
  ),
  swap: <path d="M6 12.500A10.500 10.500 0 0 1 25 10M26 4v6.500h-6.500M26 19.500A10.500 10.500 0 0 1 7 22M6 28v-6.500h6.500" stroke-width="3.500" />,
  mix: <path d="M4 10h5c7 0 7 12 14 12h4M4 22h5c2.500 0 4-1.500 5.200-3.400M17.800 13.400C19 11.500 20.500 10 23 10h4M23.500 6l4 4-4 4M23.500 18l4 4-4 4" stroke-width="3.500" />,
};
export function PlayIcon({ name, size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"
      aria-hidden="true" focusable="false">{ICONS[name]}</svg>
  );
}

const HEART = 'M16 27C7 20.500 3.500 16 3.500 11.200 3.500 7.500 6.300 5 9.600 5c2.700 0 5 1.500 6.400 4 1.400-2.500 3.700-4 6.400-4 3.300 0 6.100 2.500 6.100 6.200C28.500 16 25 20.500 16 27z';
export const Heart = ({ size = 28, fill = 'var(--c-petal-200)' }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
    <path d={HEART} fill={fill} stroke="var(--c-line)" stroke-width="3" stroke-linejoin="round" />
  </svg>
);
