// Layer 3 `body`: legs, arms, hands, torso, neck, ears and the head base, one body for everyone (STYLE.md §2.1).
// Skin colour comes from --av-skin. The geometry below is exported because clothes follow the same limbs.
import { C, capsule, circ, form, g, line, mx, outline, path, sym } from '../draw.js';

// Arms hang about 8-12 degrees out from the body; hands rest at hip height (STYLE.md §3.2).
export const ARM = { ax: 192, ay: 402, bx: 163, by: 530, r: 18 };
export const HAND = { x: 160, y: 548, r: 22 };
export const LEG = { x: 224, top: 516, ankle: 704, r1: 20, r2: 17 };

// The head: a soft bun, widest at the cheeks (eye line), narrower at the temples, a broad round chin.
export const HEAD = sym([256, 72], [
  [172, 72, 110, 128, 106, 226],
  [102, 304, 168, 352, 256, 352],
]);

// Torso: soft trapezoid, 144 wide at the shoulders, 116 at the waist, 112 at the hips, corner radius 28.
export const TORSO = sym([256, 386], [
  [230, 386, 214, 386, 204, 387],
  [190, 388, 182, 398, 184, 416],
  [192, 452, 198, 470, 198, 490],
  [198, 506, 198, 520, 202, 530],
  [208, 542, 230, 544, 256, 544],
]);

const armL = capsule(ARM.ax, ARM.ay, ARM.bx, ARM.by, ARM.r);
const armR = capsule(mx(ARM.ax), ARM.ay, mx(ARM.bx), ARM.by, ARM.r);
const legL = capsule(LEG.x, LEG.top, LEG.x, LEG.ankle, LEG.r1, LEG.r2);
const legR = capsule(mx(LEG.x), LEG.top, mx(LEG.x), LEG.ankle, LEG.r1, LEG.r2);

/** A mitten hand with a thumb bump toward the body. side -1 = viewer's left. */
export function hand(ctx, side) {
  const x = side < 0 ? HAND.x : mx(HAND.x);
  const tx = x - side * 15;
  return g({},
    circ(tx, HAND.y - 9, 9.5, `${C.skin} av-o`),
    ...form(ctx, `hand${side}`, `M${x - 22},${HAND.y}a22,22 0 1,0 44,0a22,22 0 1,0 -44,0Z`, C.skin, C.skinS, { dx: -6, dy: -6 }),
  );
}

const footL = 'M184,736C180,716 194,704 216,704C240,704 254,716 252,736Z';
const footR = 'M260,736C258,716 272,704 296,704C318,704 332,716 328,736Z';

const EAR = (x) => `M${x - 26},246a26,26 0 1,0 52,0a26,26 0 1,0 -52,0Z`;

export function Body(ctx) {
  return g({ class: 'part-body' },
    // legs and feet
    ...form(ctx, 'legL', legL, C.skin, C.skinS, { dx: -8, dy: 0 }),
    ...form(ctx, 'legR', legR, C.skin, C.skinS, { dx: -8, dy: 0 }),
    ...form(ctx, 'footL', footL, C.skin, C.skinS, { dx: -6, dy: -4 }),
    ...form(ctx, 'footR', footR, C.skin, C.skinS, { dx: -6, dy: -4 }),
    // arms behind the torso so the shoulder joins cleanly
    ...form(ctx, 'armL', armL, C.skin, C.skinS, { dx: -8, dy: -4 }),
    ...form(ctx, 'armR', armR, C.skin, C.skinS, { dx: -8, dy: -4 }),
    hand(ctx, -1),
    hand(ctx, 1),
    ...form(ctx, 'torso', TORSO, C.skin, C.skinS, { dx: -12, dy: -6 }),
    // neck, with the chin's shadow across its top
    ...form(ctx, 'neck', 'M232,330L280,330L280,392L232,392Z', C.skin, null, { stroke: null }),
    path('M232,344Q256,384 280,344L280,330L232,330Z', C.skinS),
    outline('M232,336L232,390M280,336L280,390'),
    // ears sit half outside the head edge
    ...form(ctx, 'earL', EAR(106), C.skin, C.skinS, { dx: -6, dy: -6 }),
    ...form(ctx, 'earR', EAR(406), C.skin, C.skinS, { dx: -6, dy: -6 }),
    line('M98,236Q92,250 104,258'),
    line('M414,236Q420,250 408,258'),
    // head base: flat skin, with a soft shade along the lower right jaw
    ...form(ctx, 'head', HEAD, C.skin, C.skinS, { dx: -7, dy: -7 }),
  );
}
