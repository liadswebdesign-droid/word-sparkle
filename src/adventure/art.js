// Which picture the adventure uses for what. The painted ones (public/art/adv-*.webp) have their sizes in painted.json; the
// rest is drawn here as SVG: the ground, platforms and whatever must be as long as a river or as high as a wall.
import PAINTED from './painted.json';
import { DRAWINGS, LINE, out } from './drawings.js';

const BASE = import.meta.env?.BASE_URL ?? '/';
export const artUrl = (name) => `${BASE}art/${name}.webp`;
const painted = (name) => ({ src: artUrl(name), w: PAINTED[name][0], h: PAINTED[name][1] });

const svg = (w, h, body) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`)}`;
const cloud = (x, y, s, fill, line = '') => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-66 26 a30 30 0 0 1 0 -60 a44 44 0 0 1 82 -18 a36 36 0 0 1 56 34 a24 24 0 0 1 -4 46 q-30 12 -60 0 q-38 12 -74 -2z" fill="${fill}" ${line}/></g>`;

// ---- backgrounds ----------------------------------------------------------------------------------------------------------
// Painted, repeated sideways: 800 high; far has the sky in it, near is cut out.
/** How wide a painted tile is on the stage (the files are smaller: adv_scenes.py). */
export const TILES = { far: 4800, near: 4600 };
export const SCENE_LOOK = {
  woods: { sky: 'linear-gradient(#CDE9FF, #FFF4FA 75%)' },
  cave: { sky: 'linear-gradient(#3A2A60, #6B4F9A)' },
  sky: { sky: 'linear-gradient(#A9D8FF, #FCE4F1 85%)' },
  castle: { sky: 'linear-gradient(#FFE3D3, #FCE4F1 45%, #EEE3FB)' },
};
const cache = new Map();
const once = (key, make) => cache.get(key) ?? cache.set(key, make()).get(key);
export const farUrl = (scene) => artUrl(`adv-${scene}-far`);
export const nearUrl = (scene) => artUrl(`adv-${scene}-near`);

const TOPS = {
  woods: ['#8ED79B', '#B5EBB4', '#E9BE95', '#DDAA7F'],
  cave: ['#8B78C6', '#AC9BE0', '#6D58A6', '#604B98'],
  sky: ['#FFFFFF', '#FFFFFF', '#E9F3FF', '#DCEBFB'],
  castle: ['#F3B6D4', '#FAD3E5', '#D9C6F0', '#CBB3E8'],
};
/** The top edge has no line of its own: the ground's border is it. */
export const topUrl = (scene) => once(`top:${scene}`, () => {
  const [a, b, c] = TOPS[scene];
  return svg(160, 64, `<rect width="160" height="64" fill="${c}"/><path d="M0 2 H160 V34 q-10 20 -20 2 q-10 24 -20 2 q-10 16 -20 -2 q-10 26 -20 2 q-10 18 -20 -2 q-10 24 -20 2 q-10 18 -20 -2 q-10 22 -20 -2z" fill="${a}"/><path d="M0 0 H160 V15 H0z" fill="${b}"/>`);
});
export const fillUrl = (scene) => once(`fill:${scene}`, () => {
  const [, , c, d] = TOPS[scene];
  const spots = scene === 'castle'
    ? `<g fill="none" stroke="${d}" stroke-width="6"><path d="M0 60 H200 M0 120 H200 M60 0 V60 M150 60 V120 M60 120 V180 M0 180 H200"/></g>`
    : `<g fill="${d}"><ellipse cx="46" cy="44" rx="20" ry="13"/><ellipse cx="142" cy="90" rx="26" ry="15"/><ellipse cx="70" cy="140" rx="15" ry="10"/><ellipse cx="180" cy="20" rx="11" ry="8"/></g>`;
  return svg(200, 180, `<rect width="200" height="180" fill="${c}"/>${spots}`);
});

// ---- small pieces of the world ------------------------------------------------------------------------------------------------
const plank = (w, a, b) => `<rect x="3" y="3" width="${w - 6}" height="30" rx="14" fill="${a}" ${out()}/><path d="M16 23 H${w - 16}" stroke="${b}" stroke-width="6" stroke-linecap="round"/>`;
const PLATS = {
  wood: (w) => `${plank(w, '#F0C79C', '#D9A673')}<circle cx="18" cy="15" r="3" fill="${LINE}"/><circle cx="${w - 18}" cy="15" r="3" fill="${LINE}"/>`,
  leaf: (w) => `<path d="M6 12 Q${w / 2} -8 ${w - 6} 12 Q${w - 14} 40 ${w / 2} 42 Q14 40 6 12z" fill="#9BDDA6" ${out()}/><path d="M22 18 Q${w / 2} 8 ${w - 22} 18" stroke="#5FB97A" stroke-width="5" fill="none" stroke-linecap="round"/>`,
  log: (w) => `<rect x="3" y="3" width="${w - 6}" height="40" rx="20" fill="#D9A673" ${out()}/><ellipse cx="${w - 22}" cy="23" rx="15" ry="18" fill="#F7DDBD" ${out(3.5)}/><ellipse cx="${w - 22}" cy="23" rx="6" ry="8" fill="none" ${out(3)}/><path d="M26 16 H${w - 60} M40 30 H${w - 80}" stroke="#B9824F" stroke-width="4" stroke-linecap="round"/>`,
  swing: (w) => plank(w, '#F7A8CF', '#DB7FB0'),
  stone: (w) => `<path d="M10 4 H${w - 10} Q${w} 20 ${w - 22} 40 H24 Q0 22 10 4z" fill="#B9A8E0" ${out()}/><path d="M22 14 H${w * 0.6}" stroke="#D8CCF2" stroke-width="6" stroke-linecap="round"/>`,
  crystal: (w) => `<path d="M8 4 H${w - 8} L${w - 26} 38 H26z" fill="#9CCBF5" ${out()}/><path d="M${w * 0.3} 4 L${w * 0.4} 38 M${w * 0.7} 4 L${w * 0.6} 38" stroke="#D8EEFF" stroke-width="5"/>`,
  cloud: (w) => `<path d="M22 40 a18 18 0 0 1 -2 -34 H${w - 20} a18 18 0 0 1 -2 34 q-16 12 -32 0 q-18 14 -36 0 H60 q-18 12 -38 0z" fill="#fff" ${out()}/><path d="M28 15 H${w - 40}" stroke="#FCE4F1" stroke-width="7" stroke-linecap="round"/>`,
  brick: (w) => `${plank(w, '#E7D3F8', '#CBB3E8')}<path d="M${w / 3} 4 V32 M${(w / 3) * 2} 4 V32" stroke="#CBB3E8" stroke-width="4"/>`,
  cushion: (w) => `<path d="M10 8 Q${w / 2} -4 ${w - 10} 8 Q${w + 2} 24 ${w - 10} 40 Q${w / 2} 48 10 40 Q-2 24 10 8z" fill="#FFC9DE" ${out()}/><path d="M26 18 Q${w / 2} 10 ${w - 26} 18" stroke="#FFE9F2" stroke-width="6" fill="none" stroke-linecap="round"/>`,
};
export const platUrl = (look, w) => once(`plat:${look}:${w}`, () => svg(w, 52, (PLATS[look] ?? PLATS.wood)(w)));

const PIECES = {
  mushroom: () => svg(150, 110, `<path d="M52 108 q8 -34 4 -56 h38 q-4 22 4 56z" fill="#FFF4E6" ${out()}/><path d="M6 58 Q14 4 75 4 Q136 4 144 58 Q75 78 6 58z" fill="#F58FB8" ${out()}/><circle cx="46" cy="32" r="11" fill="#fff"/><circle cx="86" cy="22" r="9" fill="#fff"/><circle cx="112" cy="44" r="10" fill="#fff"/>`),
  drum: () => svg(150, 110, `<path d="M14 40 V88 Q75 116 136 88 V40z" fill="#B79AE8" ${out()}/><ellipse cx="75" cy="38" rx="64" ry="26" fill="#FFF1B8" ${out()}/><path d="M18 52 L46 98 L75 58 L104 98 L132 52" fill="none" stroke="#FFF" stroke-width="5"/>`),
  star: () => svg(56, 56, `<path d="M28 5 Q31 4 33 9 L37 19 L48 21 Q54 23 49 28 L41 35 L43 46 Q43 52 37 50 L28 44 L19 50 Q13 52 13 46 L15 35 L7 28 Q2 23 8 21 L19 19 L23 9 Q25 4 28 5z" fill="#FFF1B8" ${out(3.5)}/><circle cx="22" cy="24" r="3.4" fill="#fff"/>`),
  cloudlet: () => svg(230, 136, `${cloud(118, 94, 1.12, '#fff', out(4))}<circle cx="96" cy="84" r="5.5" fill="${LINE}"/><circle cx="132" cy="84" r="5.5" fill="${LINE}"/><path d="M105 95 q9 9 18 0" fill="none" ${out(4)}/><circle cx="82" cy="95" r="8" fill="#F8CFE5"/><circle cx="146" cy="95" r="8" fill="#F8CFE5"/>`),
  'puff-soft': () => svg(280, 170, `${cloud(142, 114, 1.4, '#fff', out(3))}<path d="M62 84 q20 -18 44 -10" stroke="#FCE4F1" stroke-width="9" fill="none" stroke-linecap="round"/>`),
  water: () => svg(120, 190, `<path d="M0 14 q15 -14 30 0 t30 0 t30 0 t30 0 V190 H0z" fill="#8CCBF7"/><path d="M0 14 q15 -14 30 0 t30 0 t30 0 t30 0" fill="none" stroke="#fff" stroke-width="6"/><path d="M16 58 q10 -8 20 0 M74 92 q10 -8 20 0 M30 130 q10 -8 20 0" fill="none" stroke="#C4E5FD" stroke-width="5" stroke-linecap="round"/>`),
  mapPiece: () => svg(150, 130, `<path d="M14 12 L96 6 L90 24 L104 38 L96 58 L112 74 L104 92 L118 110 L84 122 L66 112 L46 124 L20 116 L24 86 L10 62 L20 38z" fill="#F7DDBD" ${out(5)}/><path d="M32 34 q22 -12 34 8 t28 18" fill="none" stroke="#C98A00" stroke-width="5" stroke-dasharray="9 9" stroke-linecap="round"/><path d="M34 92 l11 -20 l11 20z M52 96 l9 -16 l9 16z" fill="#9BDDA6" ${out(3)}/><circle cx="84" cy="88" r="7" fill="#F58FB8" ${out(3)}/>`),
  // what a swing hangs from: leaves, a rock, a cloud
  'hook-woods': () => svg(260, 110, `<g transform="translate(13 18) scale(.9 .82)"><g fill="#9BDDA6" ${out()}><path d="M30 78 a30 30 0 0 1 14 -54 a44 44 0 0 1 80 -12 a44 44 0 0 1 82 14 a30 30 0 0 1 20 54 q-26 24 -50 8 q-26 20 -52 2 q-26 18 -50 -2 q-24 14 -44 -10z"/></g><circle cx="92" cy="40" r="11" fill="#D3F0DE"/></g>`),
  'hook-cave': () => svg(260, 110, `<path d="M8 8 H252 Q236 44 206 52 L190 98 L160 60 L130 104 L98 60 L70 96 L54 50 Q20 40 8 8z" fill="#8B78C6" ${out()}/>`),
  'hook-castle': () => svg(260, 130, cloud(132, 88, 1.25, '#fff', out(3.4))),
  cart: () => svg(230, 90, `<path d="M10 12 H220 L200 62 H30z" fill="#F0C79C" ${out()}/><circle cx="62" cy="70" r="16" fill="#D9A673" ${out()}/><circle cx="168" cy="70" r="16" fill="#D9A673" ${out()}/>`),
};
export const pieceUrl = (name) => once(`piece:${name}`, PIECES[name]);

// the Wind: a huge grumpy baby cloud; its moods
export const windUrl = (mood) => artUrl(`adv-wind-${mood}`);

// ---- the things she types ------------------------------------------------------------------------------------------------------
// Which picture a word gets: a painted adv- one, a drawing (here or in drawings.js), an older picture of the game (`art` in
// words.json: prop-log, pet-dragon ...; the build keeps only names that exist), its emoji. A 🌉 is a whole night scene, no bridge.
const SIZES = { 'furn-bed': [1024, 806], 'furn-beanbag': [732, 503], 'furn-nightlight': [732, 667], 'furn-pet-bed': [732, 506], 'furn-rug': [871, 444], 'furn-toy-chest': [732, 463], 'char-unicorn': [763, 1024] };
const DRAWN = {
  bridge: (w) => [w, 190, `<path d="M6 92 H${w - 6} V124 H6z" fill="#F0C79C" ${out(5)}/><path d="M6 92 Q${w / 2} -60 ${w - 6} 92" fill="none" stroke="${LINE}" stroke-width="17"/><path d="M6 92 Q${w / 2} -60 ${w - 6} 92" fill="none" stroke="#F58FB8" stroke-width="9"/>${Array.from({ length: Math.round(w / 70) }, (_, i) => { const x = 40 + i * 70; const k = (x - 6) / (w - 12); const y = 92 - 4 * 76 * k * (1 - k); return x < w - 20 ? `<path d="M${x} ${y + 4} V92" ${out(4)}/><path d="M${x} 94 V122" stroke="#D9A673" stroke-width="4"/>` : ''; }).join('')}<path d="M60 124 q10 34 0 60 h44 q-10 -26 0 -60z M${w - 104} 124 q10 34 0 60 h44 q-10 -26 0 -60z" fill="#D9A673" ${out(4)}/>`, 92],
  ladder: (_, h) => [110, h, `<path d="M18 6 V${h - 6} M92 6 V${h - 6}" stroke="${LINE}" stroke-width="20" stroke-linecap="round"/><path d="M18 6 V${h - 6} M92 6 V${h - 6}" stroke="#F0C79C" stroke-width="11" stroke-linecap="round"/>${Array.from({ length: Math.floor(h / 46) }, (_, i) => `<path d="M22 ${28 + i * 46} H88" stroke="${LINE}" stroke-width="16" stroke-linecap="round"/><path d="M22 ${28 + i * 46} H88" stroke="#E5B585" stroke-width="8" stroke-linecap="round"/>`).join('')}`, 0],
  rope: (_, h) => [60, h, `<path d="M30 4 ${Array.from({ length: Math.floor(h / 40) }, (_, i) => `q${i % 2 ? -14 : 14} 20 0 40`).join(' ')}" fill="none" stroke="${LINE}" stroke-width="19" stroke-linecap="round"/><path d="M30 4 ${Array.from({ length: Math.floor(h / 40) }, (_, i) => `q${i % 2 ? -14 : 14} 20 0 40`).join(' ')}" fill="none" stroke="#F0C79C" stroke-width="11" stroke-linecap="round"/>`, 0],
  vine: (_, h) => [90, h, `<path d="M45 4 ${Array.from({ length: Math.floor(h / 60) }, (_, i) => `q${i % 2 ? -26 : 26} 30 0 60`).join(' ')}" fill="none" stroke="${LINE}" stroke-width="18" stroke-linecap="round"/><path d="M45 4 ${Array.from({ length: Math.floor(h / 60) }, (_, i) => `q${i % 2 ? -26 : 26} 30 0 60`).join(' ')}" fill="none" stroke="#7CCB8B" stroke-width="10" stroke-linecap="round"/>${Array.from({ length: Math.floor(h / 60) }, (_, i) => `<path d="M45 ${34 + i * 60} q${i % 2 ? -34 : 34} -26 ${i % 2 ? -36 : 36} 8 q${i % 2 ? 22 : -22} 14 ${i % 2 ? 36 : -36} -8z" fill="#9BDDA6" ${out(3.5)}/>`).join('')}`, 0],
  pole: (_, h) => [80, h, `<path d="M40 30 V${h - 8}" ${out(25)}/><path d="M40 30 V${h - 8}" stroke="#FFD98A" stroke-width="15" stroke-linecap="round"/><circle cx="40" cy="24" r="18" fill="#F7A8CF" ${out(5)}/>`, 0],
  net: (_, h) => { const d = `${[14, 47, 80, 113].map((x) => `M${x} 8 V${h - 10}`).join(' ')} ${Array.from({ length: Math.floor((h - 20) / 40) + 1 }, (_, i) => `M14 ${12 + i * 40} H113`).join(' ')}`; return [127, h, `<path d="${d}" fill="none" ${out(13)}/><path d="${d}" fill="none" stroke="#F0C79C" stroke-width="6" stroke-linecap="round"/>`, 0]; },
};
DRAWN.planks = DRAWN.plank = DRAWN.board = (w) => [w, 44, `<rect x="4" y="4" width="${w - 8}" height="28" rx="10" fill="#F0C79C" ${out(5)}/><path d="M24 18 H${w * 0.4} M${w * 0.5} 22 H${w - 30}" stroke="#D9A673" stroke-width="5" stroke-linecap="round"/>`, 4];
DRAWN.vines = DRAWN.beanstalk = DRAWN.plant = DRAWN.vine;
DRAWN.ropes = DRAWN.string = DRAWN.rope;
DRAWN.ladders = DRAWN.ladder;
DRAWN.bridges = DRAWN.bridge;
for (const [w, picture] of Object.entries(DRAWINGS)) DRAWN[w] ??= () => [...picture, picture[3] ?? 0.14 * picture[1]].slice(0, 4);

// the same things when they lie over the river
const lying = (w, h, body) => [w, h, body, 4];
const wavy = (w, dip) => `M8 14 ${Array.from({ length: Math.round((w - 16) / 80) }, () => `q20 ${dip} 40 0 t40 0`).join(' ')}`;
const LYING = {
  ladder: (w) => lying(w, 48, `<path d="M10 12 H${w - 10} M10 36 H${w - 10}" ${out(17)}/>${Array.from({ length: Math.floor((w - 40) / 46) }, (_, i) => `<path d="M${34 + i * 46} 12 V36" ${out(15)}/><path d="M${34 + i * 46} 12 V36" stroke="#E5B585" stroke-width="7"/>`).join('')}<path d="M10 12 H${w - 10} M10 36 H${w - 10}" stroke="#F0C79C" stroke-width="9" stroke-linecap="round"/>`),
  rainbow: (w) => lying(w, 76, `<path d="M30 4 H${w - 30} V58 H30z" fill="#fff" ${out(5)}/>${['#F58FB8', '#FFC48A', '#FFF1A8', '#9BDDA6', '#9CCBF5', '#B79AE8'].map((c, i) => `<path d="M30 ${9 + i * 9} H${w - 30}" stroke="${c}" stroke-width="9.5"/>`).join('')}${[34, w - 34].map((x) => `<path d="M${x - 24} 70 a15 15 0 0 1 0 -30 a20 20 0 0 1 36 -8 a17 17 0 0 1 12 38z" fill="#fff" ${out(4)}/>`).join('')}`),
  straw: (w) => lying(w, 44, `<rect x="4" y="4" width="${w - 8}" height="34" rx="15" fill="#fff" ${out(5)}/>${Array.from({ length: Math.floor((w - 60) / 46) }, (_, i) => `<path d="M${34 + i * 46} 7 h20 l-12 28 h-20z" fill="#F58FB8"/>`).join('')}`),
  rope: (w) => lying(w, 34, `<path d="${wavy(w, 7)}" fill="none" ${out(19)}/><path d="${wavy(w, 7)}" fill="none" stroke="#F0C79C" stroke-width="11" stroke-linecap="round"/>`),
  vine: (w) => lying(w, 48, `<path d="${wavy(w, 9)}" fill="none" ${out(18)}/><path d="${wavy(w, 9)}" fill="none" stroke="#7CCB8B" stroke-width="10" stroke-linecap="round"/>${Array.from({ length: Math.floor((w - 60) / 80) }, (_, i) => `<path d="M${44 + i * 80} 18 q4 24 26 24 q2 -22 -26 -24z" fill="#9BDDA6" ${out(3.5)}/>`).join('')}`),
  ice: (w) => lying(w, 50, `<rect x="4" y="4" width="${w - 8}" height="38" rx="10" fill="#D8EEFF" ${out(5)}/><path d="M24 14 H${w * 0.4} M${w * 0.6} 30 l16 -16 M${w * 0.6 + 30} 30 l16 -16" stroke="#fff" stroke-width="6" stroke-linecap="round"/>`),
};
LYING.spring = (w) => [w, 60, `<path d="M${w * 0.2} 48 L${w * 0.34} 22 L${w * 0.46} 48 L${w * 0.58} 22 L${w * 0.7} 48 L${w * 0.82} 22" fill="none" ${out(17)}/><path d="M${w * 0.2} 48 L${w * 0.34} 22 L${w * 0.46} 48 L${w * 0.58} 22 L${w * 0.7} 48 L${w * 0.82} 22" fill="none" stroke="#B9A8E0" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><rect x="6" y="4" width="${w - 12}" height="18" rx="9" fill="#F58FB8" ${out(5)}/><rect x="${w * 0.14}" y="44" width="${w * 0.72}" height="12" rx="6" fill="#8B5CD6" ${out(4)}/>`, 6];
LYING.ropes = LYING.string = LYING.zipline = LYING.rope;
LYING.vines = LYING.vine;

/** How far down a picture she stands or sits on it (0..1 of its height). */
const SEAT = {
  'adv-rowboat': 0.5, 'adv-sailboat': 0.78, 'adv-ship': 0.6, 'adv-raft': 0.22, 'adv-tub': 0.45, 'adv-whale': 0.36, 'adv-dolphin': 0.42, 'adv-turtle': 0.2, 'adv-swan': 0.6, 'adv-swing': 0.8,
  'adv-jet': 0.3, 'adv-plane': 0.36, 'adv-helicopter': 0.42, 'adv-rocket': 0.3, 'adv-balloon': 0.9, 'adv-broom': 0.42, 'adv-bird': 0.5, 'adv-butterfly': 0.5, 'adv-bat': 0.5, 'adv-bubble': 0.85,
  'adv-trampoline': 0.2, 'adv-mattress': 0.2, 'adv-sled': 0.16, 'adv-sofa': 0.5, 'adv-elephant': 0.35, 'adv-star': 0.4, 'adv-moon': 0.6, 'adv-giraffe': 0.66, 'char-unicorn': 0.66,
};

/** An elephant is no mouse: how big a word's picture is beside the others. */
const BULK = { elephant: 1.9, dinosaur: 2, giant: 1.9, rhino: 1.7, tractor: 1.7, whale: 1.9, giraffe: 2, truck: 1.7, firetruck: 1.7, bus: 1.8, train: 1.7, horse: 1.5, cow: 1.5, bear: 1.5, lion: 1.4, dragon: 1.45, house: 2, castle: 2, car: 1.5, robot: 1.25, superhero: 1.25, mouse: 0.6, ant: 0.5, bug: 0.55, bee: 0.6, ladybug: 0.5, pea: 0.5, pin: 0.6 };
export const bulk = (word) => BULK[word] ?? 1;

/** Pictures that look to the left. She rides to the right, so a whale or a swan is turned round under her. */
const LOOKS_LEFT = ['🐋', '🐬', '🐢', '🐊', '🦛', '🐴', '🦒', '🐘', '🦕', '🚣', '🚁', '🦄', '🕊️', '🦅', '🦢', '🐝', '🐞', '🦌'];
export const looksLeft = (art) => LOOKS_LEFT.includes(art?.pic);

/**
 * The picture of a thing: { src, w, h, seat } or { pic } (its emoji). o.w / o.h: the length of a bridge, the height of a
 * ladder. seat: how far below its top she stands (0..1 of its height), where the drawing knows it.
 */
export function thingArt(word, entry, o = {}) {
  const lies = o.w && LYING[word];
  const make = lies || DRAWN[word];
  if (PAINTED[entry?.art] && !(make && (o.w || o.h))) return { ...painted(entry.art), seat: SEAT[entry.art] };
  const tall = ['ladder', 'rope', 'vine', 'pole', 'net'].some((k) => DRAWN[k] === make);
  const long = !!lies || (make && [DRAWN.bridge, DRAWN.plank].includes(make));
  if (make) {
    const high = Math.round(o.h ?? 220); // in her hand or on a card a short one
    const key = `thing:${word}:${lies ? 'lying' : ''}${long ? Math.round(o.w ?? 300) : ''}:${tall ? high : ''}`;
    return once(key, () => {
      const [w, h, body, seat] = make(long ? Math.round(o.w ?? 300) : 300, tall ? high : 300);
      return { src: svg(w, h, body), w, h, seat: seat / h };
    });
  }
  if (entry?.art) {
    const [w, h] = SIZES[entry.art] ?? [320, 320];
    return { src: artUrl(entry.art), w, h, seat: SEAT[entry.art] };
  }
  return { pic: entry?.pic ?? '✨' };
}

const PETS = ['kitty', 'puppy', 'bunny', 'dragon'];
export const petUrl = (id) => artUrl(`pet-${PETS.includes(id) ? id : 'kitty'}`);
/** Who speaks: their picture. */
export const SPEAKERS = {
  muddler: () => artUrl('char-muddler'),
  unicorn: () => artUrl('char-unicorn'),
  wind: (mood) => windUrl(mood ?? 'cold'),
  bear: () => artUrl('adv-bear'),
  plane: () => artUrl('adv-paper-plane'),
};

/** Loads and decodes pictures, so that a scene never starts half drawn. A picture that fails is left out, never waited for. */
const held = new Map();
export function readyArt(urls) {
  return Promise.all(urls.filter(Boolean).map((u) => {
    if (held.has(u)) return held.get(u).done;
    const im = new Image();
    im.src = u;
    const done = (im.decode ? im.decode() : Promise.resolve()).catch(() => {});
    held.set(u, { im, done });
    return done;
  }));
}
