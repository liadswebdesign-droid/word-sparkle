// Layer 8 `face`: eyes + brows, nose, mouth, cheeks and expression extras (STYLE.md §2.4). Every expression keeps
// the same head, nose and cheek positions.
import { C, lw, ell, g, path, twinkle } from '../draw.js';
import { closedEye, openEye } from './eyes.js';

export const EXPRESSIONS = ['happy', 'giggle', 'oops', 'wow', 'sleepy'];

const brow = (cx, cy, d, extra) => path(d(cx, cy), 's-hair-s', { style: lw(6), ...extra });
// a soft resting arc 40 long
const arc = (lift = 0, arch = 8) => (cx, cy) => `M${cx - 20},${cy + 4 - lift}Q${cx},${cy - arch - lift} ${cx + 20},${cy + 4 - lift}`;

const blush = (scale = 1, opacity = 0.9) => g({ style: `opacity:${opacity}` },
  ell(156, 288, 26 * scale, 14 * scale, C.blush),
  ell(356, 288, 26 * scale, 14 * scale, C.blush),
);
const nose = () => path('M250,272Q256,279 262,272', 's-skin-s', { style: lw(4.5) });

const smile = () => path('M238,297Q256,317 274,297', 'av-i', { style: lw(5) });

const FACES = {
  happy: (ctx, style) => [
    blush(),
    nose(),
    smile(),
    openEye(ctx, -1, style), openEye(ctx, 1, style),
    brow(194, 186, arc()), brow(318, 186, arc()),
  ],
  giggle: (ctx) => [
    blush(1.3, 1),
    nose(),
    // open D-shape 44 x 26 with a pink tongue across the lower third
    g({},
      path('M234,292L278,292Q278,318 256,318Q234,318 234,292Z', C.mouth),
      path('M240,310Q256,302 272,310Q266,318 256,318Q246,318 240,310Z', C.tongue),
      path('M234,292L278,292Q278,318 256,318Q234,318 234,292Z', 'av-i', { style: lw(5) }),
    ),
    closedEye(-1), closedEye(1),
    brow(194, 186, arc(6)), brow(318, 186, arc(6)),
  ],
  oops: (ctx, style) => [
    blush(),
    nose(),
    // a small wavy line, 30 wide, two waves
    path('M241,302q3.75,-6 7.5,0t7.5,0t7.5,0t7.5,0', 'av-i', { style: lw(5) }),
    openEye(ctx, -1, style, { iris: 0.9, look: -8 }), openEye(ctx, 1, style, { iris: 0.9, look: -8 }),
    // left brow raised 10; right brow tilted down at its inner end
    brow(194, 186, arc(10)),
    brow(318, 186, (cx, cy) => `M${cx - 20},${cy + 4}Q${cx},${cy - 6} ${cx + 20},${cy - 4}`),
    // sheepish sweat drop at the upper right of the head
    path('M446,142Q458,160 458,170A12,12 0 0,1 434,170Q434,160 446,142Z', 'ln', { style: 'fill:var(--c-sky-300);stroke-width:4px' }),
    path('M441,164Q440,170 443,174', 's-hi', { style: 'stroke-width:3.5px;opacity:.9' }),
  ],
  wow: (ctx, style) => [
    blush(1, 1),
    nose(),
    ell(256, 304, 11, 14, C.mouth),
    ell(256, 304, 11, 14, 'av-i', { style: lw(5) }),
    openEye(ctx, -1, style, { scale: 1.12, roundPupil: true, twoTwinkles: true }),
    openEye(ctx, 1, style, { scale: 1.12, roundPupil: true, twoTwinkles: true }),
    brow(194, 186, arc(14, 14)), brow(318, 186, arc(14, 14)),
    // three gold twinkles pop around the head
    twinkle(66, 132, 36, 'tw-gold'), twinkle(450, 96, 30, 'tw-gold'), twinkle(454, 206, 20, 'tw-gold'),
  ],
  sleepy: (ctx, style) => [
    blush(),
    nose(),
    ell(256, 304, 10, 7, C.mouth),
    ell(256, 304, 10, 7, 'av-i', { style: lw(4.5) }),
    openEye(ctx, -1, style, { lid: 0.5 }), openEye(ctx, 1, style, { lid: 0.5 }),
    brow(194, 190, (cx, cy) => `M${cx - 20},${cy}Q${cx},${cy - 4} ${cx + 20},${cy}`),
    brow(318, 190, (cx, cy) => `M${cx - 20},${cy}Q${cx},${cy - 4} ${cx + 20},${cy}`),
    // a small crescent moon and two dots drift up from above the head
    path('M430,38A24,24 0 1,0 456,76A20,20 0 1,1 430,38Z', 'ln', { style: 'fill:var(--c-lemon-100);stroke-width:4px' }),
    ell(426, 98, 6, 6, 'ln', { style: 'fill:var(--c-lilac-200);stroke-width:3px' }),
    ell(434, 122, 4, 4, 'ln', { style: 'fill:var(--c-lilac-200);stroke-width:3px' }),
  ],
};

export function Face(ctx, eyeStyle, expr) {
  const draw = FACES[expr] || FACES.happy;
  return g({ class: `part-face expr-${FACES[expr] ? expr : 'happy'}` }, ...draw(ctx, eyeStyle));
}
