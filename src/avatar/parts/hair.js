// Layers 2 `hair-back` and 10 `hair-front`. Each style has a back mass (behind the head and body) and a front piece
// (fringe and side locks). Colour is --av-hair; two-tone streaks use --av-hair-2, which equals --av-hair unless the
// recipe's hair colour is two-tone, so streaks vanish on one-colour hair. Fringes stay above y 172 so brows and eyes
// stay clear (STYLE.md §3.2).
import { C, bumps, form, g, h, line, mx, path, sampleClosed, smooth, symLoop } from '../draw.js';

export const HAIR_COLORS = ['licorice', 'chocolate', 'chestnut', 'ginger', 'butter', 'platinum', 'bubblegum', 'lilac',
  'mint', 'sky', 'sorbet', 'unicorn'];
/** Two-tone colours: [main, second]. */
export const TWO_TONE = { unicorn: ['bubblegum', 'sky'] };

const hi = (d, w = 10) => path(d, 's-hi', { style: `stroke-width:${w}px` });

// ---------------------------------------------------------------- long wavy
const WAVY_BACK = smooth(symLoop([
  [256, 50], [176, 58], [118, 100], [90, 170], [84, 250], [88, 320], [76, 396], [90, 462], [78, 530], [96, 588],
  [146, 602], [196, 584], [256, 574],
]));
const WAVY_FRONT = smooth([
  [204, 54], [292, 52], [366, 80], [410, 136], [424, 206], [420, 276], [412, 336], [420, 392], [404, 428],
  [384, 392], [378, 330], [376, 266], [366, 214], [354, 184],
  [336, 178], [310, 177], [286, 174], [262, 170], [240, 164], [222, 156], [210, 146],
  [200, 134], [188, 148], [172, 166], [158, 182], [148, 196],
  [140, 236], [138, 294], [128, 354], [112, 404], [100, 428],
  [90, 392], [96, 330], [92, 262], [96, 190], [112, 128], [146, 80],
]);
const WAVY_STREAKS = 'M372,96C398,150 404,230 396,300C390,350 400,390 404,420L392,404C384,360 380,300 384,240C388,180 380,130 356,90Z' +
  'M140,100C112,150 104,230 108,300C112,350 104,384 100,420L112,404C122,360 128,300 126,240C124,180 132,130 160,92Z';

function wavyBack(ctx) {
  return g({},
    ...form(ctx, 'hb', WAVY_BACK, C.hair, C.hairS, { dx: -14, dy: -12 }),
    line('M118,420C104,470 112,520 108,566M394,420C408,470 400,520 404,566M102,300C96,350 104,380 96,420M410,300C416,350 408,380 416,420'),
  );
}
function wavyFront(ctx) {
  const clip = ctx.id('hfc');
  return g({},
    ...form(ctx, 'hf', WAVY_FRONT, C.hair, C.hairS, { dx: -10, dy: -10, stroke: null }),
    h('clipPath', { id: clip }, path(WAVY_FRONT)),
    path(WAVY_STREAKS, C.hair2, { 'clip-path': `url(#${clip})` }),
    path(WAVY_FRONT, 'av-o nf'),
    // strands
    line('M214,96C244,128 280,150 326,166M226,70C276,84 326,112 356,156M196,100C182,118 170,138 162,158'),
    line('M118,170C110,240 112,320 104,390M394,170C402,240 398,320 410,390M130,250C128,300 122,340 112,380M382,250C384,300 390,340 400,380'),
    hi('M150,104Q190,72 236,66'), hi('M300,72Q340,84 366,108'),
  );
}

// ---------------------------------------------------------------- two high puffy buns
const puff = (cx, cy, r) => bumps(sampleClosed(
  Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; }), 11),
{ round: 0.6 });
const BUN_L = puff(146, 88, 54);
const BUN_R = puff(mx(146), 88, 54);
const BUNS_CAP_BACK = smooth(symLoop([[256, 62], [176, 70], [120, 116], [100, 190], [104, 250], [140, 262], [256, 262]]));
const BUNS_FRONT = bumps(sampleClosed([
  [256, 60], [330, 66], [384, 104], [408, 160], [410, 214],
  [394, 200], [378, 172], [350, 150], [316, 138], [284, 132], [256, 136], [228, 132], [196, 138], [162, 150],
  [134, 172], [118, 200], [102, 214],
  [104, 160], [128, 104], [182, 66],
], 30), { round: 0.58 });

function bunsBack(ctx) {
  return g({},
    ...form(ctx, 'hcb', BUNS_CAP_BACK, C.hair, C.hairS, { dx: -10, dy: -8 }),
    ...form(ctx, 'bl', BUN_L, C.hair, C.hairS, { dx: -12, dy: -12 }),
    ...form(ctx, 'br', BUN_R, C.hair, C.hairS, { dx: -12, dy: -12 }),
    line('M126,70q10,-8 20,0M148,104q10,-8 20,0M118,96q8,-6 14,2M366,70q10,-8 20,0M346,104q10,-8 20,0M380,96q8,-6 14,2'),
    hi('M112,72Q122,52 142,46', 9), hi('M324,72Q334,52 354,46', 9),
  );
}
function bunsFront(ctx) {
  const clip = ctx.id('hbfc');
  return g({},
    ...form(ctx, 'hbf', BUNS_FRONT, C.hair, C.hairS, { dx: -10, dy: -10, stroke: null }),
    h('clipPath', { id: clip }, path(BUNS_FRONT)),
    path('M232,58C246,90 250,112 248,136L268,136C268,112 270,88 282,58Z', C.hair2, { 'clip-path': `url(#${clip})` }),
    path(BUNS_FRONT, 'av-o nf'),
    // hair ties at the base of each puff
    path('M168,112Q152,128 140,140', 'ln', { style: 'stroke-width:16px;fill:none' }),
    path('M168,112Q152,128 140,140', 'ln', { style: 'stroke:var(--c-lilac-300);stroke-width:8px;fill:none' }),
    path('M344,112Q360,128 372,140', 'ln', { style: 'stroke-width:16px;fill:none' }),
    path('M344,112Q360,128 372,140', 'ln', { style: 'stroke:var(--c-lilac-300);stroke-width:8px;fill:none' }),
    // soft coily texture marks and baby-hair swirls at the temples
    line('M200,96q8,-7 16,0M290,92q8,-7 16,0M240,80q8,-7 16,0M170,128q7,-6 14,0M330,124q7,-6 14,0'),
    line('M116,206q-2,10 8,12q8,0 6,-8M396,206q2,10 -8,12q-8,0 -6,-8'),
    hi('M196,78Q226,66 254,66', 9),
  );
}

// ---------------------------------------------------------------- short curly bob
const BOB_BACK = bumps(sampleClosed(symLoop([
  [256, 44], [172, 52], [112, 90], [78, 156], [68, 236], [74, 306], [98, 350], [150, 362], [200, 352], [256, 348],
]), 30), { round: 0.6, sweep: 0 });
const BOB_FRONT_ANCHORS = [
  [256, 56], [182, 62], [126, 98], [98, 156], [90, 226], [94, 292], [108, 324], [128, 318],
  [140, 268], [140, 210], [150, 174],
  [182, 162], [216, 168], [248, 158], [282, 168], [316, 160], [348, 172], [362, 174],
  [372, 210], [372, 268], [384, 318], [404, 324],
  [418, 292], [422, 226], [414, 156], [386, 98], [330, 62],
];
const BOB_FRONT = bumps(sampleClosed(BOB_FRONT_ANCHORS, 34), { round: 0.6, sweep: 0 });

function bobBack(ctx) {
  return g({},
    ...form(ctx, 'bb', BOB_BACK, C.hair, C.hairS, { dx: -14, dy: -12 }),
  );
}
function bobFront(ctx) {
  const clip = ctx.id('bfc');
  return g({},
    ...form(ctx, 'bf', BOB_FRONT, C.hair, C.hairS, { dx: -10, dy: -10, stroke: null }),
    h('clipPath', { id: clip }, path(BOB_FRONT)),
    path('M96,180C120,200 130,260 116,330L140,330C150,260 140,200 118,160Z' +
      'M416,180C392,200 382,260 396,330L372,330C362,260 372,200 394,160Z', C.hair2, { 'clip-path': `url(#${clip})` }),
    path(BOB_FRONT, 'av-o nf'),
    // curl marks
    line('M168,112q10,-10 20,0q4,8 -4,12M232,92q10,-10 20,0q4,8 -4,12M300,104q10,-10 20,0q4,8 -4,12' +
      'M130,170q-8,10 0,18M110,250q-6,10 2,18M382,170q8,10 0,18M402,250q6,10 -2,18M200,140q8,-8 16,0M286,138q8,-8 16,0'),
    hi('M150,96Q186,70 230,64'), hi('M298,68Q330,74 356,92', 8),
  );
}

export const HAIRS = {
  wavy: { label: 'Long waves', back: wavyBack, front: wavyFront },
  buns: { label: 'Puffy buns', back: bunsBack, front: bunsFront },
  bob: { label: 'Curly bob', back: bobBack, front: bobFront },
};
