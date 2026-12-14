// The room's camera: the room is three screens wide (lib/room.js WIDE_W) and she sees one. The whole room is one
// element (.room-stage) moved by a single translate3d, so a pan is a compositor move: no layout, no paint, no Preact
// render. Plain JS (no hooks): useRoom owns one, Stage attaches the two elements.
//
//   cam.attach(viewEl, stageEl) / cam.detach()   view = the screen-sized box that catches the pointer
//   cam.press(e)             pointerdown, CAPTURE phase on the view (every press, pieces and buttons too): stops a
//                            fling or glide where it is, and starts deciding whether this press is a tap
//   cam.down(e)              pointerdown, bubble phase (only presses on the room itself, not on a piece being
//                            decorated): a press that moves > PAN_PX sideways pans the room, with momentum on release
//   cam.eatClick(e)          true for the click that ends a pan, or the tap that stopped a fling: the stage must not
//                            walk / deselect. Decided per press, so the next real tap is never eaten. eatNext()
//   cam.toUnits(cx, cy)      screen px -> room units (wide-room x), wherever the camera is
//   cam.follow(x, ms)        glide so room x sits comfortably on screen (her walk), in step with her CSS ease
//   cam.edge(cx, tick)       a drag near a screen edge scrolls the room; tick() runs after every step. edgeStop()
//   cam.centre(), cam.visible(), cam.glideBy(du)
//   cam.onPan                set by the owner: called once per gesture that actually moves the view
//
// Momentum and glides are CSS transitions on the transform (the compositor runs them, a busy main thread cannot
// stutter them); only the finger-down drag and the edge scroll write the transform from JS, once per event / frame.
import { MID_X, ROOM_W, WIDE_W } from '../../lib/room.js';

export const PAN_PX = 10; // a press that moves less than this is a tap
const SOFT = 26; // room units of give past either end wall while a finger drags (springs back on release)
const TAU = 325; // ms, the momentum decay constant (about Android's fling feel)
// An ease-out whose starting slope is 3: with duration = 3 * distance / speed it leaves at exactly the release speed and
// then decays smoothly, which is what a fling feels like. It always lands, so a fling into a wall just stops there.
const FLING_EASE = 'cubic-bezier(0.15, 0.45, 0.3, 1)';
const EDGE_PX = 96; // the auto-scroll band at each screen edge while dragging a piece
const EDGE_SPEED = 1.1; // px per ms at the very edge
// reduced motion: glides the app starts (following her, the arrow keys) jump instead; a fling she throws still coasts
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createCamera() {
  let view = null;
  let stage = null;
  let unit = 1; // px per room unit
  let viewL = 0;
  let viewW = 0;
  let stageTop = 0;
  let pos = null; // the scroll (room units at the left screen edge) the transform is set to; null until measured
  let moving = null; // 'fling' | 'glide' while a transition runs
  let endTimer = 0;
  let g = null; // the gesture in progress
  let eat = false; // the click that ends this press is not a tap
  let ro = null;
  let edgeRaf = 0;
  let edgeX = 0;
  let edgeTick = null;
  let edgeT = 0;

  const visible = () => (unit ? viewW / unit : ROOM_W);
  const maxS = () => Math.max(0, WIDE_W - visible());
  const clampS = (s) => Math.min(maxS(), Math.max(0, s));

  const apply = (s, ms = 0, ease = 'linear', kind = 'glide') => {
    pos = s;
    clearTimeout(endTimer);
    moving = ms ? kind : null;
    if (ms) endTimer = setTimeout(() => { moving = null; }, ms + 40);
    if (!stage) return;
    stage.style.transition = ms ? `transform ${Math.round(ms)}ms ${ease}` : 'none';
    stage.style.transform = `translate3d(${(-s * unit).toFixed(2)}px, 0, 0)`;
  };
  // Where the camera really is (mid-transition the transform is already set to the end): one style read.
  const actual = () => {
    if (!moving || !stage) return pos ?? 0;
    const m = getComputedStyle(stage).transform;
    if (!m || m === 'none') return pos ?? 0;
    return -new DOMMatrixReadOnly(m).m41 / unit;
  };
  /** Stops a fling or glide where it is. Returns what was moving ('fling' | 'glide' | null). */
  const stop = () => {
    const was = moving;
    if (was) apply(actual());
    return was;
  };

  const measure = () => {
    if (!view || !stage) return;
    const vr = view.getBoundingClientRect();
    const oldVis = visible();
    viewL = vr.left;
    viewW = vr.width;
    stageTop = vr.top + stage.offsetTop;
    const w = stage.offsetWidth;
    if (!w) return;
    unit = w / WIDE_W;
    // first time: centre the middle third (her furniture from before); after a resize keep the same centre
    const centre = pos === null ? MID_X + ROOM_W / 2 : actual() + oldVis / 2;
    apply(clampS(centre - visible() / 2));
  };

  const cam = {
    onPan: null,
    attach(v, s) {
      view = v;
      stage = s;
      measure();
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(measure);
        ro.observe(view);
        ro.observe(stage);
      }
    },
    detach() {
      ro?.disconnect();
      ro = null;
      cam.edgeStop();
      endGesture();
      clearTimeout(endTimer);
      view = null;
      stage = null;
    },
    measure,
    visible,
    get scroll() { return actual(); },
    get unitPx() { return unit; },
    centre: () => actual() + visible() / 2,
    toUnits: (cx, cy) => ({ x: actual() + (cx - viewL) / unit, y: (cy - stageTop) / unit }),
    stop,
    press(e) {
      if (!e.isPrimary) return;
      eat = stop() === 'fling'; // a tap on a coasting room only stops it
    },
    /** The click that ends this press is not a tap (a piece was dragged: a mouse still clicks where it let go). */
    eatNext() { eat = true; },
    // keyboard clicks (detail 0) are never a pan's
    eatClick: (e) => {
      const r = eat && (!e || e.detail !== 0);
      eat = false;
      return r;
    },

    /** Glide so room x sits comfortably on screen; nothing when it already does. ms/ease match her walk. */
    follow(x, ms, ease = 'var(--ease-in-out)') {
      const v = visible();
      const a = actual();
      const m = v * 0.22;
      let target;
      if (x < a + m) target = x - v * 0.36;
      else if (x > a + v - m) target = x - v * 0.64;
      else return;
      target = clampS(target);
      if (Math.abs(target - a) < 2) return;
      apply(target, reduced() ? 0 : ms, ease);
    },
    glideBy(du, ms = 450) {
      const a = actual();
      const t = clampS(a + du);
      if (Math.abs(t - a) < 1) return;
      apply(t, reduced() ? 0 : ms, 'var(--ease-out)');
      cam.onPan?.();
    },
    /** A wheel or trackpad: deltaX (or deltaY for a plain mouse wheel) pans at once. */
    wheel(e) {
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (!d) return;
      const px = e.deltaMode === 1 ? d * 40 : d;
      const a = stop() ? actual() : (pos ?? 0);
      const t = clampS(a + px / unit);
      if (t !== a) { apply(t); cam.onPan?.(); }
    },

    down(e) {
      if (!e.isPrimary || e.button > 0 || g || !stage) return;
      g = { id: e.pointerId, sx: e.clientX, sy: e.clientY, s0: pos ?? 0, panning: false, moved: false, samples: [[e.timeStamp, e.clientX]] };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },

    /** A drag (a piece) at clientX: inside the edge band the room scrolls under it; tick() after each step. */
    edge(clientX, tick) {
      edgeX = clientX;
      edgeTick = tick;
      if (!edgeRaf && depthAt(clientX) && view) { edgeT = 0; edgeRaf = requestAnimationFrame(edgeStep); }
    },
    edgeStop() {
      if (edgeRaf) cancelAnimationFrame(edgeRaf);
      edgeRaf = 0;
      edgeTick = null;
    },
  };

  // -1 / +1 with strength 0..1 for a point in the left / right edge band, 0 outside
  function depthAt(cx) {
    const l = cx - viewL;
    const r = viewL + viewW - cx;
    if (l < EDGE_PX) return -Math.min(1, (EDGE_PX - l) / EDGE_PX);
    if (r < EDGE_PX) return Math.min(1, (EDGE_PX - r) / EDGE_PX);
    return 0;
  }
  function edgeStep(t) {
    const d = depthAt(edgeX);
    if (!d || !view) { edgeRaf = 0; return; }
    const dt = edgeT ? Math.min(40, t - edgeT) : 16;
    edgeT = t;
    const speed = EDGE_SPEED * (0.25 + 0.75 * d * d) * Math.sign(d); // px per ms, gentle at the band's inner edge
    const a = pos ?? 0;
    const n = clampS(a + (speed * dt) / unit);
    if (n !== a) {
      apply(n);
      cam.onPan?.();
      edgeTick?.();
    }
    edgeRaf = requestAnimationFrame(edgeStep);
  }

  // rubber band past the end walls: the further she pulls, the less it gives, never more than SOFT
  const soft = (raw) => {
    const hi = maxS();
    if (raw < 0) return -SOFT * (1 - Math.exp(raw / (SOFT * 2.5)));
    if (raw > hi) return hi + SOFT * (1 - Math.exp(-(raw - hi) / (SOFT * 2.5)));
    return raw;
  };

  function onMove(ev) {
    if (!g || ev.pointerId !== g.id) return;
    const dx = ev.clientX - g.sx;
    const dy = ev.clientY - g.sy;
    if (!g.moved && Math.hypot(dx, dy) > PAN_PX) g.moved = true;
    if (!g.panning) {
      if (Math.abs(dx) <= PAN_PX) return;
      g.panning = true;
      g.sx = ev.clientX; // start from here, so the room does not jump by the threshold
      g.s0 = pos ?? 0;
      cam.onPan?.();
    }
    g.samples.push([ev.timeStamp, ev.clientX]);
    if (g.samples.length > 8) g.samples.shift();
    apply(soft(g.s0 - (ev.clientX - g.sx) / unit));
  }

  function endGesture() {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    g = null;
  }

  function onUp(ev) {
    if (!g || ev.pointerId !== g.id) return;
    const gs = g;
    endGesture();
    if (gs.moved || gs.panning) eat = true; // the click after a pan (a mouse sends one) is not a tap
    if (!gs.panning) return;
    const p = pos ?? 0;
    const hi = maxS();
    if (p < 0 || p > hi) { apply(clampS(p), 320, 'var(--ease-out)'); return; }
    // release speed from the last ~100 ms of movement (px per ms; finger right = room moves left = scroll down)
    const now = ev.timeStamp;
    const recent = gs.samples.filter(([t]) => now - t < 100);
    let v = 0;
    if (recent.length >= 2 && now - recent[recent.length - 1][0] < 60) {
      const [t0, x0] = recent[0];
      const [t1, x1] = recent[recent.length - 1];
      if (t1 > t0) v = (x1 - x0) / (t1 - t0);
    }
    if (Math.abs(v) < 0.2) return;
    const target = clampS(p - (v * TAU) / unit);
    const dist = Math.abs(target - p) * unit; // px
    if (dist < 2) return;
    apply(target, Math.min(1500, Math.max(180, (3 * dist) / Math.abs(v))), FLING_EASE, 'fling');
  }

  return cam;
}
