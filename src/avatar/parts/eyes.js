// Eyes (part of layer 8 `face`). Two styles: `round` (the default, no lashes) and `lashes` (three small rounded
// ticks on the outer top edge, STYLE.md §2.2). Colour is --av-eyes. Every eye carries the signature twinkle catchlight.
import { C, lw, circ, ell, g, h, path, twinkle } from '../draw.js';

export const EYE_STYLES = ['round', 'lashes'];
export const EYE_COLORS = ['brown', 'hazel', 'green', 'blue', 'grey', 'violet', 'starlight'];

export const EYE = { lx: 194, rx: 318, y: 236, w: 68, ht: 84, irisW: 56, irisH: 72, pupilW: 28, pupilH: 36 };

/**
 * One open eye. side -1 = viewer's left eye (its outer edge is to the left).
 * o.scale: whole eye size (wow 1.12); o.iris: iris size (oops 0.9); o.look: pupil shift in x (oops -8);
 * o.roundPupil (wow); o.twoTwinkles (wow); o.lid: 0..1 share of the eye covered by a skin lid (sleepy 0.5).
 */
export function openEye(ctx, side, style, o = {}) {
  const cx = side < 0 ? EYE.lx : EYE.rx, cy = EYE.y;
  const s = o.scale || 1, is = (o.iris || 1) * s;
  const rx = (EYE.w / 2) * s, ry = (EYE.ht / 2) * s;
  const ix = cx + (o.look || 0) * 0.5, iy = cy + 4 * s;
  const irx = (EYE.irisW / 2) * is, iry = (EYE.irisH / 2) * is;
  const px = cx + (o.look || 0), py = iy + 2 * s;
  const prx = o.roundPupil ? 13 * s : (EYE.pupilW / 2) * is, pry = o.roundPupil ? 13 * s : (EYE.pupilH / 2) * is;
  const clip = ctx.id(`eye${side}`);
  const irisClip = ctx.id(`iris${side}`);
  const sclera = `M${cx - rx},${cy}a${rx},${ry} 0 1,0 ${2 * rx},0a${rx},${ry} 0 1,0 ${-2 * rx},0Z`;
  // catchlights: twinkle upper outer, dot lower inner (mirrored per eye)
  const tx = ix + side * 10 * s, ty = iy - 16 * s;
  const kids = [
    h('clipPath', { id: clip }, path(sclera)),
    path(sclera, C.cream),
    g({ 'clip-path': `url(#${clip})` },
      h('clipPath', { id: irisClip }, ell(ix, iy, irx, iry)),
      ell(ix, iy, irx, iry, C.eyes),
      // darker lower half of the iris (eye colour 25 % toward plum)
      ell(ix, iy + iry * 0.95, irx * 1.25, iry * 0.75, C.eyesS, { 'clip-path': `url(#${irisClip})` }),
      ell(px, py, prx, pry, C.line),
      // gloss: a soft light crescent along the bottom of the iris
      path(`M${ix - irx * 0.62},${iy + iry * 0.62}Q${ix},${iy + iry * 1.02} ${ix + irx * 0.62},${iy + iry * 0.62}`, 's-hi', { style: `stroke-width:${4 * s}px` }),
      twinkle(tx, ty, 18 * s, 'tw-white'),
      circ(ix - side * 11 * s, iy + 15 * s, 4.5 * s, C.white),
      o.twoTwinkles ? twinkle(ix - side * 9 * s, iy + 13 * s, 11 * s, 'tw-white') : null,
      o.lid ? lid(cx, cy, rx, ry, side, o.lid) : null,
    ),
    // outline: a heavier upper lid, a light lower line
    path(`M${cx - rx},${cy}a${rx},${ry} 0 0,1 ${2 * rx},0`, 'av-o nf'),
    path(`M${cx - rx},${cy}a${rx},${ry} 0 0,0 ${2 * rx},0`, 'av-i'),
  ];
  if (o.lid) kids.push(path(lidLine(cx, cy, rx, ry, side, o.lid), 'av-o nf'));
  if (style === 'lashes' && !o.lid) kids.push(lashes(cx, cy, rx, ry, side));
  return g({}, ...kids);
}

function lidY(cy, ry, amount) { return cy - ry + 2 * ry * amount; }

// Sleepy lid: skin covers the top part; the lid line droops 4 at the outer end.
function lid(cx, cy, rx, ry, side, amount) {
  const y = lidY(cy, ry, amount);
  const outer = cx + side * rx, inner = cx - side * rx;
  return path(`M${cx - rx - 4},${cy - ry - 4}L${cx + rx + 4},${cy - ry - 4}L${cx + rx + 4},${y + (side > 0 ? 4 : 0)}` +
    `Q${cx},${y + 10} ${cx - rx - 4},${y + (side < 0 ? 4 : 0)}Z`, C.skin);
}
function lidLine(cx, cy, rx, ry, side, amount) {
  const y = lidY(cy, ry, amount);
  const l = side < 0 ? y + 4 : y, r = side > 0 ? y + 4 : y;
  return `M${cx - rx + 1},${l}Q${cx},${y + 10} ${cx + rx - 1},${r}`;
}

function lashes(cx, cy, rx, ry, side) {
  // three ticks on the outer top edge; angles on the viewer's left eye, mirrored for the right
  const d = [132, 150, 168].map((deg) => {
    const a = (deg * Math.PI) / 180;
    const ex = cx - side * rx * Math.cos(a), ey = cy - ry * Math.sin(a);
    const ux = -side * Math.cos(a), uy = -Math.sin(a);
    return `M${ex.toFixed(1)},${ey.toFixed(1)}l${(ux * 9 - side * 2).toFixed(1)},${(uy * 9 - 3).toFixed(1)}`;
  }).join('');
  return path(d, 'av-o nf', { style: lw(6) });
}

/** Closed happy arcs ("^"), giggle: 56 wide, 18 high, stroke 7. */
export function closedEye(side) {
  const cx = side < 0 ? EYE.lx : EYE.rx, cy = EYE.y + 6;
  return path(`M${cx - 28},${cy + 9}Q${cx},${cy - 27} ${cx + 28},${cy + 9}`, 'av-o nf', { style: lw(7) });
}

