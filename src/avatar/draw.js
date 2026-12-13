// Drawing helpers shared by every avatar part. All parts draw on the one 512 x 768 canvas (art/STYLE.md §3),
// so nothing here positions a part: helpers only build shapes at the coordinates they are given.
import { h } from 'preact';

export { h };

// Paint classes live in avatar.css. Fills read the --av-* recolour variables, so a part never hard-codes a colour
// it should take from the recipe.
export const C = {
  skin: 'f-skin', skinS: 'f-skin-s', blush: 'f-blush',
  hair: 'f-hair', hairS: 'f-hair-s', hair2: 'f-hair-2',
  eyes: 'f-eyes', eyesS: 'f-eyes-s',
  top: 'f-top', topS: 'f-top-s', bot: 'f-bot', botS: 'f-bot-s', shoe: 'f-shoe', shoeS: 'f-shoe-s',
  line: 'f-line', cream: 'f-cream', white: 'f-white', hi: 'f-hi', mouth: 'f-mouth', tongue: 'f-tongue',
};

export const g = (props, ...kids) => h('g', props, ...kids);
export const path = (d, cls, extra) => h('path', { d, class: cls, ...extra });
export const ell = (cx, cy, rx, ry, cls, extra) => h('ellipse', { cx, cy, rx, ry, class: cls, ...extra });
export const circ = (cx, cy, r, cls, extra) => h('circle', { cx, cy, r, class: cls, ...extra });
/** An inner line (hair strand, seam, mouth): stroke 4.5 at normal size. */
export const line = (d, extra) => path(d, 'av-i', extra);
/** An outer contour on its own, no fill. */
export const outline = (d, extra) => path(d, 'av-o nf', extra);

const f = (n) => Math.round(n * 10) / 10;

/** Inline stroke width for a plum line `w` units wide at normal size; scales with --av-line-w on small avatars. */
export const lw = (w) => `stroke-width:calc(var(--av-line-w) * ${f(w / 8 * 1000) / 1000}px)`;

/**
 * A filled form with STYLE.md §2.3 shading: the shade tone shows as a hard-edged crescent on the lower right
 * (light from the upper left), made by laying the base fill over the shade, shifted up-left and clipped to the form.
 * `ctx.id(key)` gives an id unique to this avatar instance (several avatars share a page).
 */
export function form(ctx, key, d, fill, shade, opts = {}) {
  const { dx = -10, dy = -10, stroke = 'av-o', extra = {} } = opts;
  const out = [];
  if (shade) {
    const id = ctx.id(key);
    out.push(
      h('clipPath', { id }, h('path', { d })),
      path(d, shade, extra),
      // the clip sits on a wrapper: a clip-path on the shifted element itself would shift with it
      h('g', { 'clip-path': `url(#${id})` }, path(d, fill, { transform: `translate(${dx} ${dy})` })),
    );
  } else {
    out.push(path(d, fill, extra));
  }
  if (stroke) out.push(path(d, `${stroke} nf`));
  return out;
}

/** Mirror an x coordinate across the figure's centre line (x = 256). */
export const mx = (x) => 512 - x;

/** Mirror a left-side run of anchors (top centre -> bottom centre) into a closed symmetric loop for smooth/sample. */
export const symLoop = (left) => [...left, ...left.slice(1, -1).reverse().map(([x, y]) => [mx(x), y])];

/**
 * A left-right symmetric closed path. `start` is the top point on the centre line; `segs` are cubic segments
 * [c1x, c1y, c2x, c2y, x, y] running down the LEFT side and ending on the centre line. The right side is the mirror.
 */
export function sym(start, segs) {
  const pts = [start, ...segs.map((s) => [s[4], s[5]])];
  let d = `M${start[0]},${start[1]}`;
  for (const s of segs) d += `C${s[0]},${s[1]} ${s[2]},${s[3]} ${s[4]},${s[5]}`;
  for (let i = segs.length - 1; i >= 0; i--) {
    const s = segs[i];
    const p = pts[i];
    d += `C${mx(s[2])},${s[3]} ${mx(s[0])},${s[1]} ${mx(p[0])},${p[1]}`;
  }
  return d + 'Z';
}

/** A capsule (arm, leg, sleeve) from A to B, radius r1 at A and r2 at B. */
export function capsule(ax, ay, bx, by, r1, r2 = r1) {
  const len = Math.hypot(bx - ax, by - ay);
  const ux = (bx - ax) / len, uy = (by - ay) / len;
  const nx = -uy, ny = ux;
  const p = (x, y, r, s) => `${f(x + nx * r * s)},${f(y + ny * r * s)}`;
  return `M${p(ax, ay, r1, 1)}L${p(bx, by, r2, 1)}A${r2},${r2} 0 0 0 ${p(bx, by, r2, -1)}L${p(ax, ay, r1, -1)}A${r1},${r1} 0 0 0 ${p(ax, ay, r1, 1)}Z`;
}

/**
 * The twinkle (STYLE.md §1): a plump four-point star with rounded tips. `size` is the width tip to tip.
 * Rounded tips come from the stroke-linejoin of the paint class (.tw), so pass a class that strokes in its fill.
 */
export function twinkle(cx, cy, size, cls, extra) {
  const r = size / 2 - 1, k = r * 0.24;
  const d = `M${f(cx)},${f(cy - r)}Q${f(cx + k)},${f(cy - k)} ${f(cx + r)},${f(cy)}Q${f(cx + k)},${f(cy + k)} ${f(cx)},${f(cy + r)}` +
    `Q${f(cx - k)},${f(cy + k)} ${f(cx - r)},${f(cy)}Q${f(cx - k)},${f(cy - k)} ${f(cx)},${f(cy - r)}Z`;
  return path(d, cls, extra);
}

/** Catmull-Rom through closed anchors, resampled to n evenly spaced points. */
export function sampleClosed(anchors, n) {
  const dense = [];
  const m = anchors.length;
  for (let i = 0; i < m; i++) {
    const p0 = anchors[(i - 1 + m) % m], p1 = anchors[i], p2 = anchors[(i + 1) % m], p3 = anchors[(i + 2) % m];
    for (let t = 0; t < 1; t += 0.02) {
      const t2 = t * t, t3 = t2 * t;
      dense.push([0, 1].map((j) => 0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
    }
  }
  const acc = [0];
  for (let i = 1; i <= dense.length; i++) acc.push(acc[i - 1] + Math.hypot(dense[i % dense.length][0] - dense[i - 1][0], dense[i % dense.length][1] - dense[i - 1][1]));
  const total = acc[acc.length - 1];
  const out = [];
  let j = 0;
  for (let k = 0; k < n; k++) {
    const target = (k / n) * total;
    while (acc[j + 1] < target) j++;
    const a = dense[j], b = dense[(j + 1) % dense.length];
    const t = (target - acc[j]) / (acc[j + 1] - acc[j] || 1);
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}

/** Same as sampleClosed but for an open run of anchors (ends included). */
export function sampleOpen(anchors, n) {
  const pad = [anchors[0], ...anchors, anchors[anchors.length - 1]];
  const dense = [];
  for (let i = 1; i < pad.length - 2; i++) {
    const p0 = pad[i - 1], p1 = pad[i], p2 = pad[i + 1], p3 = pad[i + 2];
    for (let t = 0; t < 1; t += 0.02) {
      const t2 = t * t, t3 = t2 * t;
      dense.push([0, 1].map((j) => 0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
    }
  }
  dense.push(anchors[anchors.length - 1]);
  const acc = [0];
  for (let i = 1; i < dense.length; i++) acc.push(acc[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const total = acc[acc.length - 1];
  const out = [];
  let j = 0;
  for (let k = 0; k <= n; k++) {
    const target = (k / n) * total;
    while (j < acc.length - 2 && acc[j + 1] < target) j++;
    const a = dense[j], b = dense[j + 1];
    const t = (target - acc[j]) / (acc[j + 1] - acc[j] || 1);
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}

/**
 * Bumps (curls, tulle, puffs): arcs between successive points, bulging outward for a clockwise run.
 * `round` > 0.5 makes fuller bumps. Returns path commands without the leading M unless `move` is true.
 */
export function bumps(pts, { round = 0.62, closed = true, move = true, sweep = 1 } = {}) {
  let d = move ? `M${f(pts[0][0])},${f(pts[0][1])}` : '';
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 1; i <= n; i++) {
    const a = pts[i - 1], b = pts[i % pts.length];
    const r = f(Math.hypot(b[0] - a[0], b[1] - a[1]) * round);
    d += `A${r},${r} 0 0 ${sweep} ${f(b[0])},${f(b[1])}`;
  }
  return closed ? d + 'Z' : d;
}

/** Smooth closed path through anchors (Catmull-Rom converted to cubics). */
export function smooth(anchors, closed = true) {
  const m = anchors.length;
  const P = (i) => (closed ? anchors[(i + m) % m] : anchors[Math.max(0, Math.min(m - 1, i))]);
  let d = `M${f(anchors[0][0])},${f(anchors[0][1])}`;
  const end = closed ? m : m - 1;
  for (let i = 0; i < end; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${f(c1[0])},${f(c1[1])} ${f(c2[0])},${f(c2[1])} ${f(p2[0])},${f(p2[1])}`;
  }
  return closed ? d + 'Z' : d;
}
