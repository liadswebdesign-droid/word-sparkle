// Layers 4 `bottom`, 5 `top` and 7 `shoes` (STYLE.md §3.2 garment zones). Each part carries its colour; Avatar.jsx
// sets --av-top / --av-bottom / --av-shoes from it, and the shades follow via color-mix. A top with `dress: true`
// hides the bottom layer. Sparkles on clothes are white or pastel: gold is for reading only.
import { ARM } from '../parts/body.js';
import { C, bumps, capsule, circ, form, g, line, mx, path, sampleOpen, smooth, symLoop, twinkle } from '../draw.js';

const tw = (x, y, s = 16) => twinkle(x, y, s, 'tw-white');
const sequins = (pts) => g({}, ...pts.map(([x, y, r = 3.5]) => circ(x, y, r, C.white, { style: 'opacity:.9' })));
const fillStyle = (v) => ({ style: `fill:${v}` });

// Sleeves follow the body's arm capsule exactly (no transforms), so every top lines up with every body.
const armL = (toT, r) => {
  const bx = ARM.ax + (ARM.bx - ARM.ax) * toT, by = ARM.ay + (ARM.by - ARM.ay) * toT;
  return capsule(ARM.ax, ARM.ay - 6, bx, by, r, r);
};
const armR = (toT, r) => {
  const bx = mx(ARM.ax) + (mx(ARM.bx) - mx(ARM.ax)) * toT, by = ARM.ay + (ARM.by - ARM.ay) * toT;
  return capsule(mx(ARM.ax), ARM.ay - 6, bx, by, r, r);
};
const puffSleeve = (cx) => smooth([[cx - 30, 404], [cx - 16, 386], [cx + 8, 384], [cx + 28, 398], [cx + 30, 424], [cx + 14, 442], [cx - 12, 444], [cx - 30, 430]]);

// ---------------------------------------------------------------- tops
const POP_BODY = smooth(symLoop([[256, 398], [238, 382], [212, 378], [188, 388], [182, 414], [190, 452], [196, 490], [194, 516], [222, 522], [256, 522]]));
function popstarTop(ctx) {
  return g({},
    ...form(ctx, 'pbody', POP_BODY, C.top, C.topS, { dx: -12, dy: -8 }),
    // collar band and a sparkle belt
    path('M228,382Q256,414 284,382', 'av-i', { style: 'stroke-width:5px' }),
    path('M196,494Q256,506 316,494L316,512Q256,524 196,512Z', 'ln', { style: 'fill:var(--c-lilac-100);stroke-width:4.5px' }),
    sequins([[214, 504, 3], [236, 508, 3], [258, 509, 3], [280, 508, 3], [300, 504, 3]]),
    // one big twinkle on the chest and scattered sequins
    twinkle(256, 450, 44, 'tw-white'),
    path(twinkleOutline(256, 450, 44), 'av-i', { style: 'stroke-width:3.5px' }),
    sequins([[214, 420], [296, 428], [222, 470, 3], [292, 474, 3], [240, 482, 2.5], [276, 414, 2.5]]),
    // puff sleeves
    ...form(ctx, 'psl', puffSleeve(182), C.top, C.topS, { dx: -8, dy: -8 }),
    ...form(ctx, 'psr', puffSleeve(mx(182)), C.top, C.topS, { dx: -8, dy: -8 }),
    line('M170,404q6,14 4,30M188,396q4,18 2,40M342,404q-6,14 -4,30M324,396q-4,18 -2,40'),
    sequins([[164, 418, 3], [348, 418, 3]]),
  );
}
function twinkleOutline(cx, cy, size) {
  const r = size / 2 + 1, k = r * 0.24;
  return `M${cx},${cy - r}Q${cx + k},${cy - k} ${cx + r},${cy}Q${cx + k},${cy + k} ${cx},${cy + r}Q${cx - k},${cy + k} ${cx - r},${cy}Q${cx - k},${cy - k} ${cx},${cy - r}Z`;
}

const HOOD_BODY = smooth(symLoop([[256, 396], [236, 382], [210, 378], [184, 388], [176, 420], [186, 470], [190, 512], [186, 534], [222, 540], [256, 540]]));
function hoodieTop(ctx) {
  return g({},
    // long sleeves to the wrist, with cuffs
    ...form(ctx, 'hsl', armL(0.92, 23), C.top, C.topS, { dx: -8, dy: -4 }),
    ...form(ctx, 'hsr', armR(0.92, 23), C.top, C.topS, { dx: -8, dy: -4 }),
    ...form(ctx, 'hbody', HOOD_BODY, C.top, C.topS, { dx: -12, dy: -8 }),
    // hood folded round the neck
    ...form(ctx, 'hood', smooth([[200, 392], [206, 370], [232, 366], [256, 384], [280, 366], [306, 370], [312, 392], [284, 402], [256, 410], [228, 402]]), C.top, C.topS, { dx: -4, dy: -6 }),
    path('M232,378Q256,404 280,378', 'av-i'),
    // drawstrings
    path('M244,402L240,446M268,402L272,446', 'ln', { style: 'stroke:#fff;stroke-width:5px;fill:none' }),
    circ(240, 448, 5, `${C.white} av-i`), circ(272, 448, 5, `${C.white} av-i`),
    // kangaroo pocket with a little cloud patch
    path('M206,470Q256,462 306,470L314,516Q256,524 198,516Z', `${C.topS} av-i`),
    path('M240,500q-12,0 -10,-10q2,-8 12,-6q4,-10 14,-8q10,2 10,12q10,0 8,8q-2,6 -10,4Z', 'ln', { style: 'fill:#fff;stroke-width:3.5px' }),
    // cuffs and hem rib
    line('M156,516L186,522M356,516L326,522'),
    line('M192,526Q256,534 320,526'),
  );
}

const DRESS_BODICE = smooth(symLoop([[256, 398], [238, 382], [212, 378], [188, 388], [182, 414], [192, 456], [198, 494], [256, 500]]));
const DRESS_SKIRT = (() => {
  const hem = sampleOpen([[348, 640], [302, 652], [256, 654], [210, 652], [164, 640]], 8);
  return `M200,490L312,490C326,540 342,600 ${hem[0][0]},${hem[0][1]}` + bumps(hem, { closed: false, move: false, round: 0.62 }) +
    'C170,600 186,540 200,490Z';
})();
const DRESS_TIER = (() => {
  const hem = sampleOpen([[360, 652], [306, 666], [256, 668], [206, 666], [152, 652]], 9);
  return `M196,560L316,560C330,590 350,620 ${hem[0][0]},${hem[0][1]}` + bumps(hem, { closed: false, move: false, round: 0.62 }) + 'C162,620 182,590 196,560Z';
})();
function unicornDress(ctx) {
  return g({},
    // tulle under-tier peeking below the hem in a pastel rainbow
    path(DRESS_TIER, 'av-o', fillStyle('var(--c-mint-300)')),
    ...form(ctx, 'dskirt', DRESS_SKIRT, C.top, C.topS, { dx: -14, dy: -6 }),
    path('M168,624Q256,646 344,624', 'ln', { style: 'stroke:var(--c-sky-300);stroke-width:9px;fill:none' }),
    path('M178,602Q256,622 334,602', 'ln', { style: 'stroke:var(--c-lemon-100);stroke-width:9px;fill:none' }),
    line('M222,512L208,600M256,512L256,604M290,512L304,600'),
    tw(216, 548, 18), tw(300, 566, 14), tw(258, 584, 12), tw(184, 610, 10),
    ...form(ctx, 'dbod', DRESS_BODICE, C.top, C.topS, { dx: -12, dy: -8 }),
    // sash
    path('M196,484Q256,498 316,484L318,504Q256,518 194,504Z', 'ln', { style: 'fill:var(--c-petal-200);stroke-width:4.5px' }),
    // a little unicorn-horn appliqué with a twinkle
    path('M256,416L268,452Q256,458 244,452Z', 'ln', { style: 'fill:#fff;stroke-width:4px' }),
    line('M250,440L262,436M248,448L264,444', { style: 'stroke-width:3px' }),
    tw(232, 430, 12), tw(282, 440, 10),
    // puff sleeves
    ...form(ctx, 'dsl', puffSleeve(182), '', null, { extra: fillStyle('var(--c-petal-200)') }),
    ...form(ctx, 'dsr', puffSleeve(mx(182)), '', null, { extra: fillStyle('var(--c-petal-200)') }),
    line('M170,404q6,14 4,30M188,396q4,18 2,40M342,404q-6,14 -4,30M324,396q-4,18 -2,40'),
    path('M228,382Q256,414 284,382', 'av-i', { style: 'stroke-width:5px' }),
  );
}

// ---------------------------------------------------------------- bottoms
const TUTU = (() => {
  const hem = sampleOpen([[350, 596], [304, 608], [256, 610], [208, 608], [162, 596]], 8);
  return `M200,496L312,496C320,530 338,566 ${hem[0][0]},${hem[0][1]}` + bumps(hem, { closed: false, move: false, round: 0.62 }) + 'C174,566 192,530 200,496Z';
})();
const TUTU_UNDER = (() => {
  const hem = sampleOpen([[362, 600], [310, 618], [256, 620], [202, 618], [150, 600]], 9);
  return `M200,520L312,520C330,550 346,576 ${hem[0][0]},${hem[0][1]}` + bumps(hem, { closed: false, move: false, round: 0.62 }) + 'C166,576 182,550 200,520Z';
})();
function tutu(ctx) {
  return g({},
    ...form(ctx, 'tu2', TUTU_UNDER, C.botS, null),
    ...form(ctx, 'tu1', TUTU, C.bot, C.botS, { dx: -12, dy: -4 }),
    line('M222,520L210,596M256,522L256,604M290,520L302,596'),
    sequins([[230, 560], [282, 572], [208, 584, 3], [256, 586, 3], [318, 582, 3]]),
  );
}

const SHORTS = 'M198,494L314,494L318,584Q290,592 262,584L256,548L250,584Q222,592 194,584Z';
function shorts(ctx) {
  return g({},
    ...form(ctx, 'sh', SHORTS, C.bot, C.botS, { dx: -10, dy: -6 }),
    line('M256,500L256,546M196,570Q222,578 250,570M262,570Q290,578 316,570'),
    line('M214,512q10,6 22,4M298,512q-10,6 -22,4'),
  );
}

// ---------------------------------------------------------------- shoes
const bootL = 'M200,664L244,664L244,700C256,706 258,724 254,738L186,738C178,722 188,706 200,700Z';
const bootR = mirrorFoot(bootL);
function boots(ctx) {
  return g({},
    ...form(ctx, 'btl', bootL, C.shoe, C.shoeS, { dx: -8, dy: -6 }),
    ...form(ctx, 'btr', bootR, C.shoe, C.shoeS, { dx: -8, dy: -6 }),
    path('M184,730L256,730L256,740L184,740Z', 'ln', { style: 'fill:#fff;stroke-width:4.5px' }),
    path(mirrorFoot('M184,730L256,730L256,740L184,740Z'), 'ln', { style: 'fill:#fff;stroke-width:4.5px' }),
    line('M200,676L244,676'), line(mirrorFoot('M200,676L244,676')),
    tw(222, 704, 16), tw(290, 704, 16),
    path('M232,712Q240,710 246,716', 's-hi', { style: 'stroke-width:5px;opacity:.6' }),
  );
}

const sneakL = 'M200,690L240,690C256,694 262,716 258,732L182,732C176,714 186,696 200,690Z';
function sneakers(ctx) {
  const soleL = 'M178,728L262,728Q264,742 254,742L186,742Q176,742 178,728Z';
  return g({},
    ...form(ctx, 'skl', sneakL, C.shoe, C.shoeS, { dx: -8, dy: -6 }),
    ...form(ctx, 'skr', mirrorFoot(sneakL), C.shoe, C.shoeS, { dx: -8, dy: -6 }),
    path(soleL, 'av-o', fillStyle('var(--c-lilac-200)')), path(mirrorFoot(soleL), 'av-o', fillStyle('var(--c-lilac-200)')),
    path('M196,716Q216,700 236,716', 'ln', { style: 'stroke:var(--c-lilac-300);stroke-width:7px;fill:none' }),
    path(mirrorFoot('M196,716Q216,700 236,716'), 'ln', { style: 'stroke:var(--c-lilac-300);stroke-width:7px;fill:none' }),
    line('M212,694L226,700M214,702L230,706'), line(mirrorFoot('M212,694L226,700M214,702L230,706')),
  );
}

const flatL = 'M188,736C180,720 192,710 210,710L230,710C250,712 256,724 252,736Z';
function flats(ctx) {
  return g({},
    ...form(ctx, 'fll', flatL, C.shoe, C.shoeS, { dx: -6, dy: -4 }),
    ...form(ctx, 'flr', mirrorFoot(flatL), C.shoe, C.shoeS, { dx: -6, dy: -4 }),
    line('M206,712Q222,700 240,712'), line(mirrorFoot('M206,712Q222,700 240,712')),
    tw(216, 724, 12), tw(296, 724, 12),
  );
}

// The right foot is the left foot mirrored round its own centre line: feet centres 218 / 294 (STYLE.md §3.2).
function mirrorFoot(d) {
  return d.replace(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g, (_, x, y) => `${512 - Number(x)},${y}`);
}

export const TOPS = {
  popstar: { label: 'Pop-star top', color: '#B48CF0', draw: popstarTop },
  hoodie: { label: 'Cosy hoodie', color: '#9FE3C9', draw: hoodieTop },
  unicorn: { label: 'Unicorn dress', color: '#E0CEF7', draw: unicornDress, dress: true },
};
export const BOTTOMS = {
  tutu: { label: 'Twirl skirt', color: '#F7A8CF', draw: tutu },
  shorts: { label: 'Comfy shorts', color: '#9CCBF5', draw: shorts },
};
export const SHOES = {
  boots: { label: 'Star boots', color: '#9CCBF5', draw: boots },
  sneakers: { label: 'Sneakers', color: '#FFFFFF', draw: sneakers },
  flats: { label: 'Ballet flats', color: '#F8CFE5', draw: flats },
};
/** The three spike outfits as sets (the closet will mix pieces freely). */
export const OUTFITS = {
  popstar: { label: 'Pop star', top: 'popstar', bottom: 'tutu', shoes: 'boots' },
  cosy: { label: 'Cosy', top: 'hoodie', bottom: 'shorts', shoes: 'sneakers' },
  unicorn: { label: 'Unicorn', top: 'unicorn', bottom: 'tutu', shoes: 'flats' },
};
