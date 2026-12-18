// Which picture the adventure uses for what: the ONE file to change when the painted set arrives.
//
// PAINTED lists the painted files that exist in public/art (without .webp). Everything else is drawn here with simple
// SVG shapes, emoji and older pictures, so the chapter can be played today. To drop a painting in: add the file, add its
// name to PAINTED. The names it looks for:
//   adv-<scene>-far, adv-<scene>-near   backgrounds that repeat sideways (800 high; far has the sky in it, near is cut out)
//   adv-<scene>-top                     the top edge of the ground, repeats sideways (64 high, the walking line at 14)
//   adv-<scene>-fill                    the ground below it, repeats both ways
//   adv-bear, adv-bear-happy            the sleepy bear; the same one once he has had his snack
//   adv-wind-cold / -bored / -tired / -asleep / -happy
//   adv-plane, adv-map-castle           the paper plane, the castle on its cloud
//   adv-gate, adv-party                 the castle gate, the Muddler on his heap of crumbs
//   a word's own `art` from the spell book (adv-bridge, ...)
import { DRAWINGS, LINE, out } from './drawings.js';

export const PAINTED = new Set([]);

const BASE = import.meta.env?.BASE_URL ?? '/';
export const artUrl = (name) => `${BASE}art/${name}.webp`;
const painted = (name) => (PAINTED.has(name) ? artUrl(name) : null);

const svg = (w, h, body) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`)}`;
const cloud = (x, y, s, fill, line = '') => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-66 26 a30 30 0 0 1 0 -60 a44 44 0 0 1 82 -18 a36 36 0 0 1 56 34 a24 24 0 0 1 -4 46 q-30 12 -60 0 q-38 12 -74 -2z" fill="${fill}" ${line}/></g>`;

// ---- backgrounds ----------------------------------------------------------------------------------------------------------
const tree = (x, y, s, leaf, trunk, shine) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-13 0 q6 -60 -2 -110 h30 q-8 60 0 110z" fill="${trunk}"/><circle cx="0" cy="-150" r="70" fill="${leaf}"/><circle cx="-48" cy="-118" r="46" fill="${leaf}"/><circle cx="50" cy="-116" r="48" fill="${leaf}"/><circle cx="-22" cy="-176" r="20" fill="${shine}"/></g>`;
const crystal = (x, y, s, a, b, turn = 0) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})"><path d="M-26 0 L-30 -86 L0 -134 L30 -86 L26 0z" fill="${a}"/><path d="M0 -134 L30 -86 L26 0 L4 0z" fill="${b}"/></g>`;
const tower = (x, y, s, wall, roof, light) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-34" y="-190" width="68" height="190" rx="8" fill="${wall}"/><path d="M-50 -186 L0 -290 L50 -186z" fill="${roof}"/><path d="M-11 -120 a11 11 0 0 1 22 0 v30 h-22z" fill="${light}"/><path d="M0 -290 v-28 l26 9 l-26 9" fill="${roof}" stroke="${roof}" stroke-width="4"/></g>`;

const FAR = {
  woods: () => svg(1600, 800, `
    ${cloud(260, 150, 1.1, '#fff')}${cloud(900, 100, 0.8, '#fff')}${cloud(1320, 190, 1.25, '#fff')}
    <path d="M0 520 q200 -150 400 -40 t400 0 t400 -20 t400 60 V800 H0z" fill="#CFEFDD"/>
    ${[90, 330, 560, 820, 1060, 1290, 1500].map((x, i) => tree(x, 560 + (i % 3) * 14, 0.9 + (i % 3) * 0.16, i % 2 ? '#BFE8D0' : '#D3F0DE', '#C9BFD9', '#E4F8EB')).join('')}
    <path d="M0 590 q200 -60 400 -10 t400 0 t400 0 t400 10 V800 H0z" fill="#BDE7CC"/>`),
  cave: () => svg(1600, 800, `
    <path d="M0 0 H1600 V110 q-60 130 -120 20 q-60 -60 -110 60 q-40 120 -90 -40 q-90 -90 -170 10 q-50 170 -110 -10 q-90 -70 -160 40 q-40 90 -90 -50 q-110 -80 -190 30 q-40 130 -100 -30 q-90 -60 -150 30 q-60 110 -110 -40 q-90 -60 -200 -20z" fill="#54407F"/>
    <path d="M0 620 q160 -90 330 -30 t380 -30 t420 20 t470 40 V800 H0z" fill="#54407F"/>
    ${[160, 470, 760, 1080, 1400].map((x, i) => crystal(x, 640, 0.9 + (i % 2) * 0.4, ['#7C66B8', '#6A86C4', '#A56FB4'][i % 3], ['#6A56A4', '#5A74B2', '#935FA3'][i % 3], (i % 3) * 9 - 9)).join('')}`),
  sky: () => svg(1600, 800, `${[[160, 180, 1.1], [520, 420, 1.5], [860, 140, 0.9], [1120, 520, 1.3], [1420, 260, 1.6], [330, 650, 1.7], [760, 690, 1.4], [1300, 700, 1.9]].map(([x, y, s]) => cloud(x, y, s, '#fff')).join('')}`),
  castle: () => svg(1600, 800, `
    ${cloud(300, 130, 1, '#fff')}${cloud(1180, 90, 0.9, '#fff')}
    ${[[130, 1.3], [260, 0.9], [620, 1.5], [760, 1], [900, 1.25], [1290, 1.45], [1450, 1]].map(([x, s], i) => tower(x, 640, s, '#EADCFA', i % 2 ? '#D9C0F4' : '#F6CFE4', '#FFF6D8')).join('')}
    <path d="M0 620 h1600 v180 H0z" fill="#EADCFA"/>${Array.from({ length: 20 }, (_, i) => `<rect x="${i * 80 + 8}" y="592" width="44" height="40" rx="6" fill="#EADCFA"/>`).join('')}
    ${[60, 420, 800, 1180, 1540].map((x) => cloud(x, 740, 2.2, '#FFF7FC')).join('')}`),
};
const NEAR = {
  woods: () => svg(1400, 800, `
    ${[[130, 1.5], [560, 1.25], [930, 1.6], [1260, 1.3]].map(([x, s], i) => tree(x, 690, s, i % 2 ? '#8FD6AE' : '#A4DFB8', '#A98BB0', '#BDEBCB')).join('')}
    ${[330, 740, 1090].map((x, i) => `<g transform="translate(${x} 690)"><circle cx="0" cy="-40" r="56" fill="#97DAB2"/><circle cx="56" cy="-26" r="40" fill="#8FD6AE"/><circle cx="-56" cy="-22" r="38" fill="#8FD6AE"/>${[[-30, -50], [16, -66], [50, -34]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="8" fill="${i % 2 ? '#FFF' : '#F8CFE5'}"/>`).join('')}</g>`).join('')}
    <path d="M0 700 q90 -34 180 -8 t180 4 t180 -6 t180 8 t180 -4 t180 4 t320 2 V800 H0z" fill="#8FD6AE"/>`),
  cave: () => svg(1400, 800, `
    ${[[110, 1.5, -8], [190, 1, 14], [620, 1.7, 6], [700, 1.1, -14], [1150, 1.4, -5], [1230, 0.9, 16]].map(([x, s, r], i) => crystal(x, 720, s, ['#9FE3C9', '#F7A8CF', '#9CCBF5'][i % 3], ['#7CCDB2', '#E08ABA', '#78ABDD'][i % 3], r)).join('')}
    <path d="M0 690 q120 -50 240 -10 t260 0 t300 0 t300 0 t300 10 V800 H0z" fill="#3F2E66"/>`),
  sky: () => svg(1400, 800, `${[[120, 720, 1.8], [470, 760, 2.4], [860, 730, 2], [1230, 765, 2.5]].map(([x, y, s]) => cloud(x, y, s, '#FFF7FC')).join('')}`),
  castle: () => svg(1400, 800, `
    ${[80, 780].map((x) => `<g transform="translate(${x} 0)"><rect x="0" y="150" width="46" height="560" rx="10" fill="#E3CDF3"/><rect x="-12" y="120" width="70" height="44" rx="10" fill="#D5BBEE"/><rect x="240" y="150" width="46" height="560" rx="10" fill="#E3CDF3"/><rect x="228" y="120" width="70" height="44" rx="10" fill="#D5BBEE"/><path d="M40 150 q103 130 206 0" fill="none" stroke="#F3B6D4" stroke-width="14"/><path d="M120 200 l24 0 l0 90 l-12 -14 l-12 14z" fill="#F3B6D4"/></g>`).join('')}
    ${[470, 1180].map((x) => `<g transform="translate(${x} 430)"><path d="M-70 150 V-40 a70 70 0 0 1 140 0 V150z" fill="#CFE6FB"/><path d="M0 -110 V150 M-70 20 H70" stroke="#E3CDF3" stroke-width="12"/><path d="M-70 150 V-40 a70 70 0 0 1 140 0 V150z" fill="none" stroke="#D5BBEE" stroke-width="14"/></g>`).join('')}
    <rect y="690" width="1400" height="110" fill="#DCC5F0"/>`),
};

/** A scene's look: sky (CSS), far and near (a tile w px wide), how fast they pass, the ground's top and fill. */
export const SCENE_LOOK = {
  woods: { sky: 'linear-gradient(#CDE9FF, #FFF4FA 75%)', far: 1600, near: 1400 },
  cave: { sky: 'linear-gradient(#3A2A60, #6B4F9A)', far: 1600, near: 1400 },
  sky: { sky: 'linear-gradient(#A9D8FF, #FCE4F1 85%)', far: 1600, near: 1400 },
  castle: { sky: 'linear-gradient(#FFE3D3, #FCE4F1 45%, #EEE3FB)', far: 1600, near: 1400 },
};
const cache = new Map();
const once = (key, make) => cache.get(key) ?? cache.set(key, make()).get(key);
export const farUrl = (scene) => painted(`adv-${scene}-far`) ?? once(`far:${scene}`, FAR[scene]);
export const nearUrl = (scene) => painted(`adv-${scene}-near`) ?? once(`near:${scene}`, NEAR[scene]);

const TOPS = {
  woods: ['#8ED79B', '#B5EBB4', '#E9BE95', '#DDAA7F'],
  cave: ['#8B78C6', '#AC9BE0', '#6D58A6', '#604B98'],
  sky: ['#FFFFFF', '#FFFFFF', '#E9F3FF', '#DCEBFB'],
  castle: ['#F3B6D4', '#FAD3E5', '#D9C6F0', '#CBB3E8'],
};
/** The drawn top has no line of its own (the ground's border is it); a painted one brings its line, 14 px down. */
export const topPainted = (scene) => PAINTED.has(`adv-${scene}-top`);
export const topUrl = (scene) => painted(`adv-${scene}-top`) ?? once(`top:${scene}`, () => {
  const [a, b, c] = TOPS[scene];
  return svg(160, 64, `<rect width="160" height="64" fill="${c}"/><path d="M0 2 H160 V34 q-10 20 -20 2 q-10 24 -20 2 q-10 16 -20 -2 q-10 26 -20 2 q-10 18 -20 -2 q-10 24 -20 2 q-10 18 -20 -2 q-10 22 -20 -2z" fill="${a}"/><path d="M0 0 H160 V15 H0z" fill="${b}"/>`);
});
export const fillUrl = (scene) => painted(`adv-${scene}-fill`) ?? once(`fill:${scene}`, () => {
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
  'puff-storm': () => svg(280, 196, `${cloud(142, 114, 1.4, '#A9A3D8', out(3))}<path d="M110 92 l16 7 M170 92 l-16 7" ${out(5)}/><circle cx="121" cy="110" r="6" fill="${LINE}"/><circle cx="159" cy="110" r="6" fill="${LINE}"/><path d="M130 128 q10 -8 20 0" fill="none" ${out(4)}/><path d="M96 168 l-10 20 M140 170 l-10 20 M184 168 l-10 20" stroke="#9CCBF5" stroke-width="7" stroke-linecap="round"/>`),
  water: () => svg(120, 190, `<path d="M0 14 q15 -14 30 0 t30 0 t30 0 t30 0 V190 H0z" fill="#8CCBF7"/><path d="M0 14 q15 -14 30 0 t30 0 t30 0 t30 0" fill="none" stroke="#fff" stroke-width="6"/><path d="M16 58 q10 -8 20 0 M74 92 q10 -8 20 0 M30 130 q10 -8 20 0" fill="none" stroke="#C4E5FD" stroke-width="5" stroke-linecap="round"/>`),
  plane: () => painted('adv-plane') ?? svg(160, 120, `<path d="M8 58 L152 8 L96 112 L70 74z" fill="#fff" ${out(5)}/><path d="M152 8 L70 74 L64 108 L86 88" fill="#E0CEF7" ${out(5)}/>`),
  bear: () => painted('adv-bear') ?? svg(360, 250, bearBody(false)),
  'bear-happy': () => painted('adv-bear-happy') ?? svg(360, 250, bearBody(true)),
  gate: () => painted('adv-gate') ?? svg(170, 330, `<path d="M4 326 V90 a81 81 0 0 1 162 0 V326z" fill="#B98BD6" ${out(7)}/><path d="M44 30 V326 M85 10 V326 M126 30 V326" ${out(5)}/><path d="M6 130 H164 M6 240 H164" stroke="#8B5CD6" stroke-width="16"/><circle cx="138" cy="186" r="14" fill="#FFF1B8" ${out(5)}/>`),
  arch: () => svg(300, 430, `<path d="M6 426 V130 H30 V100 H70 V130 H110 V100 H190 V130 H230 V100 H270 V130 H294 V426 H235 V190 a85 85 0 0 0 -170 0 V426z" fill="#E7D3F8" ${out(6)}/><path d="M6 170 H60 M240 170 H294 M6 300 H60 M240 300 H294" stroke="#CBB3E8" stroke-width="6"/>`),
  party: () => painted('adv-party') ?? svg(420, 130, `<path d="M10 124 Q40 40 130 52 Q190 4 260 46 Q370 36 410 124z" fill="#F7DDBD" ${out(5)}/>${[[80, 90], [140, 76], [200, 60], [262, 84], [330, 78], [366, 104], [112, 108], [230, 106], [300, 110]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${6 + (i % 3) * 3}" fill="${['#D9A673', '#F58FB8', '#9BDDA6'][i % 3]}"/>`).join('')}`),
  mapCastle: () => painted('adv-map-castle') ?? svg(300, 230, `${[[84, 172, 0.36, '#B98BD6'], [222, 172, 0.36, '#9CCBF5'], [118, 176, 0.42, '#9CCBF5'], [188, 176, 0.42, '#B98BD6'], [153, 180, 0.54, '#F58FB8']].map(([x, y, s, roof]) => tower(x, y, s, '#FFF7E8', roof, '#8B5CD6')).join('')}<path d="M34 218 a29 29 0 0 1 6 -57 a30 30 0 0 1 48 -12 a36 36 0 0 1 64 4 a34 34 0 0 1 62 -4 a30 30 0 0 1 44 20 a25 25 0 0 1 4 49z" fill="#fff" ${out(5)}/><path d="M52 178 q12 -10 26 -4" stroke="#FCE4F1" stroke-width="8" fill="none" stroke-linecap="round"/>`),
  mapPiece: () => svg(150, 130, `<path d="M14 12 L96 6 L90 24 L104 38 L96 58 L112 74 L104 92 L118 110 L84 122 L66 112 L46 124 L20 116 L24 86 L10 62 L20 38z" fill="#F7DDBD" ${out(5)}/><path d="M32 34 q22 -12 34 8 t28 18" fill="none" stroke="#C98A00" stroke-width="5" stroke-dasharray="9 9" stroke-linecap="round"/><path d="M34 92 l11 -20 l11 20z M52 96 l9 -16 l9 16z" fill="#9BDDA6" ${out(3)}/><circle cx="84" cy="88" r="7" fill="#F58FB8" ${out(3)}/>`),
  // what a swing hangs from: leaves, a rock, a cloud
  'hook-woods': () => svg(260, 110, `<g fill="#9BDDA6" ${out()}><path d="M30 78 a30 30 0 0 1 14 -54 a44 44 0 0 1 80 -12 a44 44 0 0 1 82 14 a30 30 0 0 1 20 54 q-26 24 -50 8 q-26 20 -52 2 q-26 18 -50 -2 q-24 14 -44 -10z"/></g><circle cx="92" cy="40" r="11" fill="#D3F0DE"/>`),
  'hook-cave': () => svg(260, 110, `<path d="M8 8 H252 Q236 44 206 52 L190 98 L160 60 L130 104 L98 60 L70 96 L54 50 Q20 40 8 8z" fill="#8B78C6" ${out()}/>`),
  'hook-castle': () => svg(260, 130, cloud(132, 88, 1.25, '#fff', out(3.4))),
  cart: () => svg(230, 90, `<path d="M10 12 H220 L200 62 H30z" fill="#F0C79C" ${out()}/><circle cx="62" cy="70" r="16" fill="#D9A673" ${out()}/><circle cx="168" cy="70" r="16" fill="#D9A673" ${out()}/>`),
};
function bearBody(happy) {
  const eye = happy ? 'M86 118 q9 -12 18 0 M128 118 q9 -12 18 0' : 'M86 116 q9 9 18 0 M128 116 q9 9 18 0';
  return `<ellipse cx="226" cy="166" rx="124" ry="80" fill="#C99468" ${out(6)}/><ellipse cx="240" cy="186" rx="76" ry="48" fill="#E7BE95"/>
    <ellipse cx="318" cy="222" rx="34" ry="22" fill="#C99468" ${out(6)}/><circle cx="62" cy="72" r="26" fill="#C99468" ${out(6)}/><circle cx="168" cy="66" r="26" fill="#C99468" ${out(6)}/>
    <circle cx="62" cy="72" r="11" fill="#F3B6D4"/><circle cx="168" cy="66" r="11" fill="#F3B6D4"/><ellipse cx="116" cy="134" rx="90" ry="80" fill="#D6A377" ${out(6)}/>
    <ellipse cx="116" cy="164" rx="42" ry="30" fill="#F7DDBD"/><ellipse cx="116" cy="150" rx="14" ry="10" fill="${LINE}"/>
    <path d="${eye}" fill="none" ${out(6)}/><path d="M102 ${happy ? 170 : 174} q14 ${happy ? 20 : 8} 28 0" fill="none" ${out(5)}/><circle cx="58" cy="150" r="14" fill="#F3B6D4" opacity=".8"/><circle cx="174" cy="150" r="14" fill="#F3B6D4" opacity=".8"/>
    <ellipse cx="150" cy="226" rx="40" ry="20" fill="#C99468" ${out(6)}/>`;
}
export const pieceUrl = (name) => once(`piece:${name}`, PIECES[name]);

// the Wind: a huge grumpy baby cloud; its moods
const WIND = {
  cold: ['#BFD9F5', '<path d="M150 118 l26 10 M262 118 l-26 10" ', 'q14 -14 28 0 t28 0'],
  bored: ['#D9CFF0', '<path d="M148 122 h32 M236 122 h32" ', 'q28 0 56 0'],
  tired: ['#E6D2F0', '<path d="M150 112 l26 -6 M262 112 l-26 -6" ', 'q28 34 56 0'],
  asleep: ['#FCE4F1', '<path d="M150 134 q14 12 28 0 M238 134 q14 12 28 0" ', 'q28 16 56 0'],
  happy: ['#FFEFF6', '<path d="M150 136 q14 -18 28 0 M238 136 q14 -18 28 0" ', 'q28 40 56 0'],
};
export const windUrl = (mood) => painted(`adv-wind-${mood}`) ?? once(`wind:${mood}`, () => {
  const [fill, brow, mouth] = WIND[mood] ?? WIND.cold;
  const eyes = mood === 'asleep' || mood === 'happy' ? '' : `<ellipse cx="166" cy="142" rx="13" ry="${mood === 'cold' ? 17 : 10}" fill="${LINE}"/><ellipse cx="250" cy="142" rx="13" ry="${mood === 'cold' ? 17 : 10}" fill="${LINE}"/><circle cx="162" cy="136" r="4.5" fill="#fff"/><circle cx="246" cy="136" r="4.5" fill="#fff"/>`;
  return svg(420, 300, `<path d="M70 250 a62 62 0 0 1 -8 -118 a88 88 0 0 1 130 -82 a84 84 0 0 1 148 46 a66 66 0 0 1 22 130 a50 50 0 0 1 -74 34 a60 60 0 0 1 -98 6 a56 56 0 0 1 -86 -2 a40 40 0 0 1 -34 -14z" fill="${fill}" ${out(7)}/>
    ${eyes}${brow}fill="none" ${out(8)}/><path d="M180 184 ${mouth}" fill="none" ${out(8)}/><ellipse cx="126" cy="174" rx="22" ry="13" fill="#F7A8CF" opacity=".75"/><ellipse cx="290" cy="174" rx="22" ry="13" fill="#F7A8CF" opacity=".75"/>`);
});

// ---- the things she types ------------------------------------------------------------------------------------------------------
// Which picture a word gets: a painted adv- one, a drawing (here or in drawings.js), an older picture of the game (`art` in
// words.json: prop-log, pet-dragon ...; the build keeps only names that exist), its emoji. A 🌉 is a whole night scene, no bridge.
const SIZES = { 'furn-bed': [1024, 806], 'furn-beanbag': [732, 503], 'furn-nightlight': [732, 667], 'furn-pet-bed': [732, 506], 'furn-rug': [871, 444], 'furn-toy-chest': [732, 463], 'char-unicorn': [763, 1024] };
const DRAWN = {
  bridge: (w) => [w, 190, `<path d="M6 92 H${w - 6} V124 H6z" fill="#F0C79C" ${out(5)}/><path d="M6 92 Q${w / 2} -60 ${w - 6} 92" fill="none" stroke="${LINE}" stroke-width="17"/><path d="M6 92 Q${w / 2} -60 ${w - 6} 92" fill="none" stroke="#F58FB8" stroke-width="9"/>${Array.from({ length: Math.round(w / 70) }, (_, i) => { const x = 40 + i * 70; const k = (x - 6) / (w - 12); const y = 92 - 4 * 76 * k * (1 - k); return x < w - 20 ? `<path d="M${x} ${y + 4} V92" ${out(4)}/><path d="M${x} 94 V122" stroke="#D9A673" stroke-width="4"/>` : ''; }).join('')}<path d="M60 124 q10 34 0 60 h44 q-10 -26 0 -60z M${w - 104} 124 q10 34 0 60 h44 q-10 -26 0 -60z" fill="#D9A673" ${out(4)}/>`, 92],
  boat: () => [280, 230, `<path d="M140 130 V14" ${out(8)}/><path d="M150 20 Q236 60 226 118 H150z" fill="#FCE4F1" ${out(5)}/><path d="M132 40 Q82 74 76 118 H132z" fill="#D8EEFF" ${out(5)}/><path d="M10 136 H270 Q258 210 206 214 H74 Q22 210 10 136z" fill="#F58FB8" ${out(6)}/><path d="M22 166 H258" stroke="#fff" stroke-width="10"/>`, 136],
  raft: () => [260, 80, `${[0, 1, 2, 3, 4].map((i) => `<rect x="${8 + i * 49}" y="10" width="46" height="46" rx="20" fill="${i % 2 ? '#E5B585' : '#F0C79C'}" ${out(4.5)}/>`).join('')}<path d="M8 24 H252 M8 44 H252" stroke="#FFF4E6" stroke-width="8"/><path d="M8 24 H252 M8 44 H252" stroke="${LINE}" stroke-width="2" stroke-dasharray="4 8"/>`, 12],
  ladder: (_, h) => [110, h, `<path d="M18 6 V${h - 6} M92 6 V${h - 6}" stroke="${LINE}" stroke-width="20" stroke-linecap="round"/><path d="M18 6 V${h - 6} M92 6 V${h - 6}" stroke="#F0C79C" stroke-width="11" stroke-linecap="round"/>${Array.from({ length: Math.floor(h / 46) }, (_, i) => `<path d="M22 ${28 + i * 46} H88" stroke="${LINE}" stroke-width="16" stroke-linecap="round"/><path d="M22 ${28 + i * 46} H88" stroke="#E5B585" stroke-width="8" stroke-linecap="round"/>`).join('')}`, 0],
  rope: (_, h) => [60, h, `<path d="M30 4 ${Array.from({ length: Math.floor(h / 40) }, (_, i) => `q${i % 2 ? -14 : 14} 20 0 40`).join(' ')}" fill="none" stroke="${LINE}" stroke-width="19" stroke-linecap="round"/><path d="M30 4 ${Array.from({ length: Math.floor(h / 40) }, (_, i) => `q${i % 2 ? -14 : 14} 20 0 40`).join(' ')}" fill="none" stroke="#F0C79C" stroke-width="11" stroke-linecap="round"/>`, 0],
  vine: (_, h) => [90, h, `<path d="M45 4 ${Array.from({ length: Math.floor(h / 60) }, (_, i) => `q${i % 2 ? -26 : 26} 30 0 60`).join(' ')}" fill="none" stroke="${LINE}" stroke-width="18" stroke-linecap="round"/><path d="M45 4 ${Array.from({ length: Math.floor(h / 60) }, (_, i) => `q${i % 2 ? -26 : 26} 30 0 60`).join(' ')}" fill="none" stroke="#7CCB8B" stroke-width="10" stroke-linecap="round"/>${Array.from({ length: Math.floor(h / 60) }, (_, i) => `<path d="M45 ${34 + i * 60} q${i % 2 ? -34 : 34} -26 ${i % 2 ? -36 : 36} 8 q${i % 2 ? 22 : -22} 14 ${i % 2 ? 36 : -36} -8z" fill="#9BDDA6" ${out(3.5)}/>`).join('')}`, 0],
  pole: (_, h) => [80, h, `<path d="M40 30 V${h - 8}" ${out(25)}/><path d="M40 30 V${h - 8}" stroke="#FFD98A" stroke-width="15" stroke-linecap="round"/><circle cx="40" cy="24" r="18" fill="#F7A8CF" ${out(5)}/>`, 0],
  net: (_, h) => { const d = `${[14, 47, 80, 113].map((x) => `M${x} 8 V${h - 10}`).join(' ')} ${Array.from({ length: Math.floor((h - 20) / 40) + 1 }, (_, i) => `M14 ${12 + i * 40} H113`).join(' ')}`; return [127, h, `<path d="${d}" fill="none" ${out(13)}/><path d="${d}" fill="none" stroke="#F0C79C" stroke-width="6" stroke-linecap="round"/>`, 0]; },
  balloon: () => [200, 300, `<path d="M100 6 a88 92 0 0 1 60 158 L122 214 H78 L40 164 A88 92 0 0 1 100 6z" fill="#F58FB8" ${out(6)}/><path d="M100 6 q-40 90 -10 206 h20 q30 -116 -10 -206z" fill="#FFF1B8" ${out(4)}/><path d="M78 214 L74 246 M122 214 L126 246" ${out(4)}/><path d="M62 244 H138 L130 292 H70z" fill="#E5B585" ${out(5)}/>`, 244],
};
DRAWN.planks = DRAWN.plank = DRAWN.board = (w) => [w, 44, `<rect x="4" y="4" width="${w - 8}" height="28" rx="10" fill="#F0C79C" ${out(5)}/><path d="M24 18 H${w * 0.4} M${w * 0.5} 22 H${w - 30}" stroke="#D9A673" stroke-width="5" stroke-linecap="round"/>`, 4];
DRAWN.ship = DRAWN.canoe = DRAWN.boats = DRAWN.sailboat = DRAWN.boat;
DRAWN.vines = DRAWN.beanstalk = DRAWN.plant = DRAWN.vine;
DRAWN.ropes = DRAWN.string = DRAWN.rope;
DRAWN.ladders = DRAWN.ladder;
DRAWN.bridges = DRAWN.bridge;
DRAWN.hotairballoon = DRAWN.balloon;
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
  if (entry?.art && PAINTED.has(entry.art)) return { src: artUrl(entry.art), w: 320, h: 320 };
  const lies = o.w && LYING[word];
  const make = lies || DRAWN[word];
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
  if (entry?.art && !entry.art.startsWith('adv-')) {
    const [w, h] = SIZES[entry.art] ?? [320, 320];
    return { src: artUrl(entry.art), w, h };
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
  bear: () => pieceUrl('bear'),
  plane: () => pieceUrl('plane'),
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
