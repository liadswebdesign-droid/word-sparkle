// The pictures of the puzzles: a thing (painted when there is one, else its emoji), a crystal with its sign, a hollow tree.
import { thingOf } from './names.js';

const BASE = import.meta.env.BASE_URL;

export function Thing({ id, class: cls = '' }) {
  if (id.startsWith('swing')) return <Swing class={cls} />;
  const { pic, art } = thingOf(id);
  return art
    ? <img class={`advp-thing ${cls}`} src={`${BASE}art/${art}.webp`} alt="" draggable={false} />
    : <span class={`advp-thing advp-emoji ${cls}`} aria-hidden="true">{pic}</span>;
}

const Swing = ({ class: cls }) => (
  <svg class={`advp-thing ${cls}`} viewBox="0 0 48 48" aria-hidden="true">
    <path d="M11 0V36M37 0V36" stroke="#B98A4E" stroke-width="4" stroke-linecap="round" />
    <rect x="4" y="34" width="40" height="9" rx="4" fill="#F7A8CF" stroke="var(--c-line)" stroke-width="3" />
  </svg>
);

// ---- crystals: every sign has its own shape and its own color, so neither has to do the job alone ----------------------
const PATHS = {
  star: 'M12 2l2.9 6.6 7.1.7-5.4 4.7 1.6 7L12 17.3 5.8 21l1.6-7L2 9.3l7.1-.7z',
  moon: 'M15 2.5A10 10 0 1 0 21.5 16 8.5 8.5 0 0 1 15 2.5z',
  heart: 'M12 21C3 14.5 1.5 10.5 2.6 7.2 4 3 9.5 2.5 12 7c2.5-4.5 8-4 9.4.2C22.5 10.5 21 14.5 12 21z',
  drop: 'M12 2c4 5.5 7 8.8 7 12.5a7 7 0 0 1-14 0C5 10.8 8 7.5 12 2z',
  sun: 'M12 1v5M12 18v5M1 12h5M18 12h5M4.2 4.2l3.5 3.5M16.3 16.3l3.5 3.5M19.8 4.2l-3.5 3.5M7.7 16.3l-3.5 3.5M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z',
  bolt: 'M14 1L4 14h6l-2 9L20 9h-7z',
  leaf: 'M4 20C2 8 10 2 21 3c1 11-5 19-17 17zM4 20L14 10',
  ring: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
  square: 'M4 4h16v16H4z',
  triangle: 'M12 3L22 21H2z',
  wave: 'M1 9c3.5-5 7.5-5 11 0s7.5 5 11 0M1 17c3.5-5 7.5-5 11 0s7.5 5 11 0',
  plus: 'M9 2h6v7h7v6h-7v7H9v-7H2V9h7z',
  flower: 'M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM12 9.5c-4-3-3-8 0-8s4 5 0 8zM14.5 12c3-4 8-3 8 0s-5 4-8 0zM12 14.5c4 3 3 8 0 8s-4-5 0-8zM9.5 12c-3 4-8 3-8 0s5-4 8 0z',
  crown: 'M2 20V6l5.5 5L12 3l4.5 8L22 6v14z',
  fish: 'M2 12c4-7 11-7 15-1l5-5v12l-5-5c-4 6-11 6-15-1z',
  eye: 'M1 12c6-9 16-9 22 0-6 9-16 9-22 0zM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
};
const LINES = new Set(['sun', 'wave', 'ring', 'leaf', 'flower', 'eye']); // drawn as lines, not filled
const HUES = {
  star: '#FFE08A', moon: '#B9C8FF', heart: '#FFB3CC', drop: '#9ED8FF', sun: '#FFD0A0', bolt: '#FFF0A0', leaf: '#A9E8BE', ring: '#D9BCFF',
  square: '#FFC2A8', triangle: '#A5E7E0', wave: '#A8C9FF', plus: '#FFB9DF', flower: '#F3C6FF', crown: '#FFDB85', fish: '#AEEFD0', eye: '#CFD6F2',
};
export function Crystal({ sign, class: cls = '' }) {
  return (
    <svg class={`advp-crystal ${cls}`} viewBox="0 0 60 68" role="img" aria-label={`crystal with a ${sign}`}>
      <path d="M30 2L56 18V48L30 66 4 48V18z" fill={HUES[sign]} stroke="var(--c-line)" stroke-width="3.5" stroke-linejoin="round" />
      <path d="M30 2L56 18 44 22 30 13 16 22 4 18z" fill="#fff" opacity=".55" />
      <path d="M16 22V45L30 55 44 45V22L30 13z" fill="#fff" opacity=".32" />
      <g transform="translate(16 21) scale(1.16)" fill={LINES.has(sign) ? 'none' : 'var(--c-line)'} stroke="var(--c-line)" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><path d={PATHS[sign]} /></g>
    </svg>
  );
}

// ---- hollow trees: the color has its own crown shape, so a tree can be told apart without seeing the color ------------
const LEAVES = {
  red: ['#F0706E', '#F8A09A'], pink: ['#F9B4D6', '#FDD6E9'], white: ['#FFFFFF', '#EAF1FA'],
  green: ['#6CC58A', '#A3DEB4'], yellow: ['#FFD95E', '#FFEBA3'], black: ['#4C4460', '#776D8F'],
};
const CROWNS = { // each 120 wide, about 120 high, its foot at y 120
  red: 'M60 2C92 2 116 26 116 60S92 118 60 118 4 94 4 60 28 2 60 2z',
  pink: 'M60 118C24 122 0 104 6 80-4 58 12 38 28 38 30 12 54 2 70 14 92 6 110 24 104 44 122 56 120 84 104 92 100 112 80 120 60 118z',
  white: 'M60 2C78 20 112 28 112 62 112 96 88 118 60 118S8 96 8 62C8 28 42 20 60 2z',
  green: 'M60 0L92 40H80L106 78H92L118 118H2L28 78H14L40 40H28z',
  yellow: 'M60 2L76 22 102 18 100 46 118 62 100 80 102 106 76 102 60 118 44 102 18 106 20 80 2 62 20 46 18 18 44 22z',
  black: 'M20 6H100Q116 6 116 24V100Q116 118 100 118H20Q4 118 4 100V24Q4 6 20 6z',
};
/** open: what peeps out of the hollow ('tunnel' = the way in, or an emoji). */
export function Tree({ tree, open }) {
  const top = tree.tall ? 4 : 92;
  const [leaf, shine] = LEAVES[tree.color];
  return (
    <svg class="advp-tree-svg" viewBox="0 0 120 300" aria-hidden="true">
      <path d={`M38 ${top + 90}C42 ${top + 150} 40 270 20 296H100C80 270 78 ${top + 150} 82 ${top + 90}z`} fill="#C99A6E" stroke="var(--c-line)" stroke-width="3.5" stroke-linejoin="round" />
      <g transform={`translate(0 ${top})`}>
        <path d={CROWNS[tree.color]} fill={leaf} stroke="var(--c-line)" stroke-width="3.5" stroke-linejoin="round" />
        <path d="M26 40c6-14 18-22 32-24" fill="none" stroke={shine} stroke-width="8" stroke-linecap="round" />
      </g>
      <path d="M42 296V262a18 18 0 0 1 36 0V296z" fill={open ? '#3B2350' : '#A9774E'} stroke="var(--c-line)" stroke-width="3.5" stroke-linejoin="round" />
      {open === 'tunnel' && <path d="M47 296V266a13 13 0 0 1 26 0V296z" fill="var(--c-gold)" class="advp-tunnel" />}
      {!open && <><path d="M54 248v46M66 248v46" stroke="#8C5F3B" stroke-width="2.5" /><circle cx="71" cy="274" r="3" fill="var(--c-gold)" stroke="var(--c-line)" stroke-width="1.5" /></>}
      {open && open !== 'tunnel' && <text x="60" y="292" font-size="27" text-anchor="middle">{open}</text>}
    </svg>
  );
}
