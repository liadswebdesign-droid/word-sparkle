// A picture of "who did where", made of the three parts' emoji, as a page of a storybook: the place stands big on painted
// ground, who is in it, on it or beside it (as the sentence says), and what who does shows twice: a bubble with the
// action's picture, and the way who moves (`effect`, styles .sc-fx-*). Sizes follow the box it is put in, so the same scene
// is a small choice, the big show and a page of the book.
//   <SillyScene who={part} did={part} where={part} play="loop" | "once" | undefined />   any part may still be missing
import { Pic } from './parts.jsx';

/**
 * How who and the place stand together. Default by the first word: in = who looks out of it, on = who stands on top,
 * at = who stands in front. The exceptions:
 *   lap   who lies on the middle of it (flat or round things)      front   a place to be in: who stands before it
 *   hole  who comes up out of it
 */
const STAND = {
  lap: 'in a pan|in a dish|in a bed|in a puzzle|in an onion|in a balloon|in a cloud|in a rocket|on a kite|on a pizza|on the moon|in a chair|on a star|in a shell|in a tree',
  front: 'in the sand|in a lake|in a river|in a forest|in a garden|in a jungle|in a puddle|in the rain|on a road|on a farm|on a bridge|in a hut|in a tent|in a house|in a shop',
  hole: 'in a pit',
};
const stands = new Map(Object.entries(STAND).flatMap(([how, texts]) => texts.split('|').map((t) => [t, how])));
export const standOf = (text) => stands.get(text) ?? { in: 'in', on: 'on' }[text.split(' ')[0]] ?? 'front';

/** Low things: who comes down this much (% of the scene) so as to sit on them and not float. */
const LOW = { 'on a sled': 13, 'on a bike': 13, 'in a car': 13, 'in a purse': 9, 'on a hill': 10, 'on a rock': 8, 'on a ship': 8, 'in a truck': 8, 'on a plane': 10, 'on a drum': 8, 'on the piano': 7, 'in a basket': 4, 'on a train': 3, 'on a log': 3 };

/** What is painted behind it. Anything not named here is in a room. */
const GROUND = {
  land: 'in a pit|on a log|in a hut|on a hill|on a rock|on a bus|in a truck|in a car|on a bike|on a road|in a tent|on a farm|in a house|at school|at the castle|at the circus|in a garden|on a train|in a shop|on a bridge|in a basket|in a puddle',
  wood: 'in a forest|in a jungle|in a tree',
  sea: 'on a ship|in a boat|in a lake|in a river',
  sand: 'in the sand|in a shell',
  sky: 'on a plane|on a kite|in a balloon|in a cloud',
  night: 'on a star|on the moon|in a rocket',
  snow: 'on a sled',
  rain: 'in the rain',
};
const grounds = new Map(Object.entries(GROUND).flatMap(([g, texts]) => texts.split('|').map((t) => [t, g])));
export const groundOf = (text) => grounds.get(text) ?? 'room';

const ink = { stroke: 'var(--c-line)', 'stroke-opacity': 0.55, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };
const Cloud = ({ x, y, s = 1, fill = 'var(--c-cloud)' }) => <path transform={`translate(${x} ${y}) scale(${s})`} d="M-22 8a9 9 0 0 1 1-17 13 13 0 0 1 24-4 11 11 0 0 1 18 8 7 7 0 0 1-1 13z" fill={fill} {...ink} />;
const Star = ({ x, y, s = 1 }) => <path transform={`translate(${x} ${y}) scale(${s})`} d="M0-8C1-2 2-1 8 0 2 1 1 2 0 8-1 2-2 1-8 0-2-1-1-2 0-8z" fill="var(--c-cloud)" />;
const Hill = ({ d, fill }) => <path d={d} fill={fill} {...ink} />;
/** Drawn on 200 x 300, the bottom 200 x 200 always in view. */
const PAINT = {
  room: () => <>
    <rect width="200" height="300" fill="var(--c-petal-100)" />
    {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={i * 40 + 10} width="20" height="250" fill="var(--c-petal-200)" opacity="0.55" />)}
    <path d="M0 246h200v54H0z" fill="var(--c-peach-100)" /><path d="M0 246h200" {...ink} fill="none" /><path d="M0 238h200v8H0z" fill="var(--c-cloud)" {...ink} />
  </>,
  land: () => <>
    <rect width="200" height="300" fill="var(--c-sky-100)" /><Cloud x={34} y={120} /><Cloud x={156} y={90} s={1.1} /><Cloud x={88} y={96} s={0.7} />
    <Hill d="M-10 232Q50 190 110 228T215 214V310H-10z" fill="var(--c-mint-100)" /><Hill d="M-10 252Q70 232 130 246T215 240V310H-10z" fill="var(--c-mint-300)" />
  </>,
  wood: () => <>
    <rect width="200" height="300" fill="var(--c-mint-100)" /><Cloud x={40} y={94} /><Cloud x={158} y={112} s={0.8} />
    {[[14, 206, 30], [60, 214, 26], [146, 212, 28], [188, 204, 32]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill="var(--c-mint-300)" {...ink} />)}
    <Hill d="M-10 244Q90 226 215 246V310H-10z" fill="#b9e3a4" />
  </>,
  sea: () => <>
    <rect width="200" height="300" fill="var(--c-sky-100)" /><Cloud x={42} y={112} /><Cloud x={160} y={94} s={0.9} />
    <path d="M0 226q12-10 25 0t25 0 25 0 25 0 25 0 25 0 25 0 25 0V300H0z" fill="var(--c-sky-300)" {...ink} /><path d="M10 262q8-7 16 0t16 0M120 254q8-7 16 0t16 0M70 284q8-7 16 0t16 0" fill="none" stroke="var(--c-cloud)" stroke-width="4" stroke-linecap="round" />
  </>,
  sand: () => <>
    <rect width="200" height="300" fill="var(--c-sky-100)" /><Cloud x={150} y={94} /><Cloud x={40} y={116} s={0.8} />
    <path d="M0 206h200v60H0z" fill="var(--c-sky-300)" {...ink} /><Hill d="M-10 244Q60 224 120 240T215 232V310H-10z" fill="var(--c-lemon-100)" />
  </>,
  sky: () => <>
    <rect width="200" height="300" fill="var(--c-sky-300)" /><Cloud x={30} y={130} s={1.2} /><Cloud x={168} y={196} s={1.2} /><Cloud x={120} y={100} /><Cloud x={48} y={278} s={2} /><Cloud x={150} y={290} s={2.200} />
  </>,
  night: () => <>
    <rect width="200" height="300" fill="var(--c-lilac-300)" />{[[24, 120, 1], [60, 40, 1.3], [104, 136, 0.8], [178, 190, 1.2], [20, 220, 0.9], [130, 60, 0.9], [184, 30, 1.1]].map(([x, y, s]) => <Star key={`${x}${y}`} x={x} y={y} s={s} />)}
    <Hill d="M-10 276Q90 248 215 276V310H-10z" fill="var(--c-lilac-200)" />
  </>,
  snow: () => <>
    <rect width="200" height="300" fill="var(--c-sky-100)" />{[[30, 120], [90, 60], [170, 130], [140, 30], [50, 190], [186, 70]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="5" fill="var(--c-cloud)" />)}
    <Hill d="M-10 232Q60 204 120 226T215 214V310H-10z" fill="var(--c-cloud)" /><Hill d="M-10 256Q80 240 215 254V310H-10z" fill="var(--c-cream)" />
  </>,
  rain: () => <>
    <rect width="200" height="300" fill="var(--c-lilac-200)" />{[[24, 130], [70, 70], [118, 110], [170, 60], [180, 160], [40, 190], [96, 30]].map(([x, y]) => <path key={x} d={`M${x} ${y}l-6 18`} stroke="var(--c-sky-300)" stroke-width="5" stroke-linecap="round" />)}
    <Hill d="M-10 250Q80 234 215 248V310H-10z" fill="var(--c-mint-300)" />
  </>,
};

/** Nothing on the page yet: a pencil and the line it has begun. */
const Pencil = () => (
  <svg class="sc-pencil" viewBox="0 0 120 100" aria-hidden="true" focusable="false">
    <path d="M10 84q10-14 20 0t20 0 20 0" fill="none" stroke="var(--c-lilac-300)" stroke-width="6" stroke-linecap="round" />
    <g stroke="var(--c-line)" stroke-width="3.500" stroke-linejoin="round"><path d="M72 82l4-20 34-40 14 12-34 40z" fill="var(--c-petal-200)" transform="translate(-4 2)" /><path d="M68 84l4-20 14 12z" fill="var(--c-peach-100)" /><path d="M106 24l6-7q5-4 10 0t3 10l-5 9z" fill="var(--c-wand-100)" transform="translate(-4 2)" /></g>
  </svg>
);

export function SillyScene({ who, did, where, play, class: cls = '' }) {
  const how = where ? standOf(where.text) : 'front';
  const Paint = PAINT[where ? groundOf(where.text) : 'blank'];
  return (
    <span class={`sc is-${how} ${where ? '' : 'has-no-place'} ${cls}`}>
      <span class="sc-page">
        {!Paint && !who && !did && <Pencil />}
        {Paint && <svg class="sc-ground" viewBox="0 0 200 300" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false"><Paint /></svg>}
        <span class="sc-stage">
          {where && <span key={where.id} class="sc-place"><Pic pic={where.pic} /></span>}
          {who && (
            <span key={who.id} class="sc-who" style={{ '--low': `${LOW[where?.text] ?? 0}cqmin` }}>
              <span key={`${did?.id}${play}`} class={`sc-move ${did && play ? `sc-fx-${did.effect} is-${play}` : ''}`}><Pic pic={who.pic} /><i class="sc-fx" aria-hidden="true" /></span>
            </span>
          )}
          {did && <span key={did.id} class="sc-did"><Pic pic={did.pic} /></span>}
        </span>
      </span>
    </span>
  );
}
