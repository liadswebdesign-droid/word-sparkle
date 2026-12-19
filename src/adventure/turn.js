// She turns her head and body. Her pictures are all drawn from the front, so each look is made from them: the picture is
// slid sideways as if it were painted on a round head and a round body. The middle (face, fringe, buttons) moves the way
// she looks, the side she turns away gets narrow, and the outline stays. It works for every skin, hair and outfit.
//   shift(x, y)     how far the picture moves at this point when she looks all the way right, in avatar canvas px
//   warp(...)       one look of a picture
//   LOOKS, lookAt   the looks that are drawn, and the one nearest to a number from -1 (left) to 1 (right)
import { AVATAR_CANVAS } from '../avatar/recipe.js';

export const LOOKS = Object.freeze([-1, -0.66, -0.33, 0, 0.33, 0.66, 1]);
export const lookAt = (look) => Math.max(0, Math.min(LOOKS.length - 1, Math.round((look + 1) * 3)));

/** The canvas px that are drawn: a hat rises above the avatar's box, and below BOTTOM there are only legs. */
export const TOP = -96;
export const BOTTOM = 640;

const MID = 254;
const HEAD = { r: 136, by: 41 }; // as wide as her cheeks: an ear is not stretched
const BODY = { r: 100, by: 24 };
const NECK = [285, 335]; // above it all head, below it all body
const ASIDE = 10; // and the whole head comes a little forward

const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const round = (x, { r, by }) => { const u = (x - MID) / r; return Math.abs(u) < 1 ? by * (1 - u * u) ** 2 : 0; };

export function shift(x, y) {
  const body = smooth(NECK[0], NECK[1], y);
  const hem = 1 - 0.5 * smooth(470, 600, y); // a hem turns less than a waist: her legs do not turn under it
  return (1 - body) * round(x, HEAD) + body * hem * round(x, BODY) + ASIDE * (1 - smooth(300, 480, y));
}

let table = null; // shift() for every pixel of this size, made once
function shifts(width, height) {
  if (table?.width === width && table.height === height) return table.px;
  const k = width / AVATAR_CANVAS.width;
  const px = new Float32Array(width * height);
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) px[i] = shift((x + 0.5) / k, (y + 0.5) / k + TOP) * k;
  table = { width, height, px };
  return px;
}

/** src: RGBA pixels of her from the front (width x height, from TOP down). out: the same size, filled with this look. */
export function warp(src, out, width, height, look) {
  if (!look) { out.set(src); return out; }
  const by = shifts(width, height);
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i++) {
      const at = Math.max(0, Math.min(width - 1.001, x - look * by[i]));
      const x0 = Math.floor(at);
      const f = at - x0;
      const a = (y * width + x0) * 4;
      const b = a + 4;
      const wa = src[a + 3] * (1 - f); // clear pixels have no colour to give
      const wb = src[b + 3] * f;
      const alpha = wa + wb;
      const o = i * 4;
      out[o + 3] = alpha;
      if (alpha < 0.5) { out[o] = 0; out[o + 1] = 0; out[o + 2] = 0; continue; }
      out[o] = (src[a] * wa + src[b] * wb) / alpha;
      out[o + 1] = (src[a + 1] * wa + src[b + 1] * wb) / alpha;
      out[o + 2] = (src[a + 2] * wa + src[b + 2] * wb) / alpha;
    }
  }
  return out;
}
