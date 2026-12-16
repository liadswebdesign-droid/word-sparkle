// The garden that Word Garden grows: the pond meadow, a light, a sky and eight flowers that come out differently every
// round. Everything is decided by `look` (a number both seats rolled), so two tablets draw the same garden.
import { useState } from 'preact/hooks';
import { createRng, shuffled, int } from '../../play/rng.js';
import { FLOWERS } from '../../play/garden.js';

const BASE = import.meta.env.BASE_URL;
const LINE = { stroke: 'var(--c-line)', 'stroke-width': 3.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };
/** [petals, middle] */
const COLORS = [
  ['var(--c-petal-200)', 'var(--c-lemon-100)'],
  ['var(--c-lilac-300)', 'var(--c-cream)'],
  ['var(--c-sky-300)', 'var(--c-lemon-100)'],
  ['var(--c-peach-100)', 'var(--c-petal-200)'],
  ['var(--c-cloud)', 'var(--c-peach-100)'],
  ['var(--c-lemon-100)', 'var(--c-petal-200)'],
  ['var(--c-lilac-100)', 'var(--c-lilac-300)'],
  ['var(--c-petal-100)', 'var(--c-mint-300)'],
];
const around = (n, draw) => Array.from({ length: n }, (_, k) => draw(k, (k * 360) / n));
const HEART = 'M0 0C-20-12-24-34-12-40c7-3 11 2 12 7 1-5 5-10 12-7C24-34 20-12 0 0z';

/** The heads, centred on (70, 58) of a 140 x 190 box. */
const HEADS = [
  // daisy
  (p, m) => <>{around(9, (k, a) => <ellipse key={k} cx="70" cy="26" rx="13" ry="24" transform={`rotate(${a} 70 58)`} fill={p} {...LINE} />)}<circle cx="70" cy="58" r="17" fill={m} {...LINE} /></>,
  // tulip
  (p, m) => <><path d="M40 34c10 4 18 12 30 12s20-8 30-12c6 34-6 62-30 62S34 68 40 34z" fill={p} {...LINE} /><path d="M70 20c14 14 18 34 0 62-18-28-14-48 0-62z" fill={m} {...LINE} /></>,
  // five round petals
  (p, m) => <>{around(5, (k, a) => <circle key={k} cx="70" cy="33" r="22" transform={`rotate(${a} 70 58)`} fill={p} {...LINE} />)}<circle cx="70" cy="58" r="14" fill={m} {...LINE} /></>,
  // a pom-pom
  (p, m) => <>{around(10, (k, a) => <circle key={k} cx="70" cy="28" r="12" transform={`rotate(${a} 70 58)`} fill={p} {...LINE} />)}<circle cx="70" cy="58" r="28" fill={p} {...LINE} />{around(6, (k, a) => <circle key={`i${k}`} cx="70" cy="44" r="8" transform={`rotate(${a} 70 58)`} fill={m} {...LINE} stroke-width="3" />)}</>,
  // hearts
  (p, m) => <>{around(5, (k, a) => <path key={k} d={HEART} transform={`translate(70 58) rotate(${a})`} fill={p} {...LINE} />)}<circle cx="70" cy="58" r="10" fill={m} {...LINE} /></>,
  // a rolled rose
  (p, m) => <><path d="M30 52c0-22 18-36 40-36s40 14 40 36-18 42-40 42-40-20-40-42z" fill={p} {...LINE} /><path d="M44 60c-4-20 14-32 28-30 18 2 24 18 18 30-5 10-20 14-28 6-7-7-2-18 8-18 7 0 9 7 5 11" fill={m} {...LINE} /></>,
  // bells
  (p, m) => <>{[['var(--c-line)', 12], ['var(--c-leaf)', 5.5]].map(([c, w]) => <path key={c} d="M70 92C70 60 60 30 34 24M70 72c4-24 14-34 34-36M70 62C70 40 72 24 72 18" fill="none" stroke={c} stroke-width={w} stroke-linecap="round" />)}
    {[[34, 24, -14], [104, 34, 14], [72, 14, 0]].map(([x, y, t], k) => <g key={k} transform={`translate(${x} ${y}) rotate(${t})`}><path d="M-17 32c4-6 3-32 17-32s13 26 17 32c-6 6-28 6-34 0z" fill={p} {...LINE} /><circle cx="0" cy="38" r="5" fill={m} {...LINE} stroke-width="3" /></g>)}</>,
  // a tall spike
  (p, m) => <>{[[70, 10, 9], [58, 24, 11], [82, 24, 11], [54, 44, 13], [86, 44, 13], [70, 34, 13], [56, 66, 14], [84, 66, 14], [70, 56, 14], [70, 80, 14]].map(([x, y, r], k) => <circle key={k} cx={x} cy={y} r={r} fill={k % 3 === 2 ? m : p} {...LINE} stroke-width="3" />)}</>,
  // a star lily
  (p, m) => <>{around(6, (k, a) => <path key={k} d="M70 58C54 46 56 22 70 12c14 10 16 34 0 46z" transform={`rotate(${a} 70 58)`} fill={k % 2 ? m : p} {...LINE} />)}<circle cx="70" cy="58" r="8" fill="var(--c-cream)" {...LINE} /></>,
  // a sunny one with two rows
  (p, m) => <>{around(12, (k, a) => <ellipse key={k} cx="70" cy="24" rx="9" ry="20" transform={`rotate(${a} 70 58)`} fill={p} {...LINE} stroke-width="3" />)}<circle cx="70" cy="58" r="24" fill={m} {...LINE} /><circle cx="62" cy="54" r="3" fill="var(--c-line)" /><circle cx="78" cy="54" r="3" fill="var(--c-line)" /><path d="M62 65c5 5 11 5 16 0" fill="none" {...LINE} stroke-width="3" /></>,
];

/** One flower in a 140 x 190 box, its stem ending at the bottom middle. */
export function Flower({ kind, color }) {
  const [petal, middle] = COLORS[color % COLORS.length];
  return (
    <>
      <g class="gs-stem">
        <path d="M70 186C66 160 74 130 70 84" stroke="var(--c-line)" stroke-width="13" stroke-linecap="round" fill="none" />
        <path d="M70 186C66 160 74 130 70 84" stroke="var(--c-leaf)" stroke-width="6.500" stroke-linecap="round" fill="none" />
        <path d="M69 156c-28 2-44-12-50-34 26-2 46 10 50 34zM72 142c26 0 42-13 47-34-25-1-43 11-47 34z" fill="var(--c-mint-300)" {...LINE} />
      </g>
      <g class="gs-head">{HEADS[kind % HEADS.length](petal, middle)}</g>
    </>
  );
}

// where the eight stand, in the order they grow: the middle of the stem's foot (% of the width), front or back row
const SPOTS = [[50, 1], [41, 0], [32, 1], [59, 0], [68, 1], [24, 0], [83, 1], [76, 0]];
const LIGHTS = ['none', 'linear-gradient(var(--c-petal-200), var(--c-peach-100) 24%, transparent 46%)', 'linear-gradient(var(--c-lilac-300), var(--c-petal-200) 26%, transparent 46%)', 'linear-gradient(var(--c-sky-300), var(--c-lemon-100) 28%, transparent 46%)'];

const Balloon = ({ x, y, s = 1, a, b }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-12 62l4 22h16l4-22" fill="none" {...LINE} stroke-width="3" />
    <path d="M0-50c34 0 50 24 50 48C50 24 24 46 12 62h-24C-24 46-50 24-50-2c0-24 16-48 50-48z" fill={a} {...LINE} />
    <path d="M0-50c16 0 22 24 22 48S12 46 6 62H-6C-12 46-22 22-22-2s6-48 22-48z" fill={b} {...LINE} />
    <rect x="-12" y="82" width="24" height="18" rx="6" fill="var(--c-peach-100)" {...LINE} />
  </g>
);
const Kite = ({ x, y, t, a, b }) => (
  <g transform={`translate(${x} ${y}) rotate(${t})`}>
    <path d="M0 52c10 20-14 26-4 46s-8 24-4 40" fill="none" {...LINE} stroke-width="3" />
    <path d="M0-46 34 0 0 52-34 0z" fill={a} {...LINE} /><path d="M0-46 34 0H-34z" fill={b} {...LINE} />
  </g>
);
const Bird = ({ x, y, s = 1, c }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <ellipse cx="0" cy="0" rx="24" ry="17" fill={c} {...LINE} /><path d="M22-4l14 5-14 5z" fill="var(--c-peach-100)" {...LINE} stroke-width="3" />
    <circle cx="12" cy="-4" r="2.800" fill="var(--c-line)" /><path d="M-4-4c-8-22-26-22-30-14 4 12 14 18 30 14z" fill="var(--c-cloud)" {...LINE} />
  </g>
);
const Butterfly = ({ x, y, s = 1, c }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} fill={c} {...LINE}>
    <path d="M0 0C-8-24-34-22-30-4c2 10 18 10 30 4zM0 0c8-24 34-22 30-4-2 10-18 10-30 4zM0 2c-14 0-22 14-12 20 8 4 12-8 12-20zM0 2c14 0 22 14 12 20-8 4-12-8-12-20z" />
    <path d="M0-6v26" fill="none" />
  </g>
);
const SKIES = [
  () => <g class="gs-rainbow" fill="none" stroke-width="20"><rect x="280" y="30" width="720" height="360" stroke="none" />{['petal-200', 'peach-100', 'lemon-100', 'mint-300', 'lilac-300'].map((c, i) => <path key={c} d={`M${300 + i * 20} 380A${340 - i * 20} ${330 - i * 20} 0 0 1 ${980 - i * 20} 380`} stroke={`var(--c-${c})`} />)}</g>,
  () => <><Balloon x={526} y={74} a="var(--c-petal-200)" b="var(--c-cream)" /><Balloon x={972} y={84} s={0.8} a="var(--c-lilac-300)" b="var(--c-lemon-100)" /></>,
  () => <><Kite x={520} y={72} t={-16} a="var(--c-petal-200)" b="var(--c-lilac-200)" /><Kite x={764} y={66} t={18} a="var(--c-mint-300)" b="var(--c-lemon-100)" /></>,
  () => <><Bird x={500} y={78} c="var(--c-petal-200)" /><Bird x={570} y={48} s={0.8} c="var(--c-lemon-100)" /><g transform="translate(968 74) scale(-1 1)"><Bird x={0} y={0} c="var(--c-mint-300)" /></g></>,
];

/** look -> what this garden is like. */
function plan(look) {
  const rng = createRng(look);
  return {
    flip: rng() < 0.5, light: int(rng, LIGHTS.length), sky: int(rng, SKIES.length),
    kinds: shuffled(rng, HEADS.map((_, i) => i)).slice(0, FLOWERS), colors: shuffled(rng, COLORS.map((_, i) => i)),
  };
}

export function GardenScene({ look, made, party, say }) {
  const g = plan(look);
  const [heard, setHeard] = useState(null);
  const Sky = SKIES[g.sky];
  return (
    <div class={`gs ${party ? 'is-party' : ''}`}>
      <div class={`gs-place ${g.flip ? 'is-flipped' : ''}`} aria-hidden="true"><img src={`${BASE}art/scene-frog-pond.webp`} alt="" width="1800" height="1200" draggable={false} /></div>
      <div class="gs-light" style={{ background: LIGHTS[g.light] }} aria-hidden="true" />
      <svg class="gs-sky" viewBox="0 0 1280 400" preserveAspectRatio="xMidYMin meet" aria-hidden="true">{!(party && g.sky) && <Sky />}{party && <><Butterfly x={300} y={250} c="var(--c-lilac-300)" /><Butterfly x={985} y={230} s={0.9} c="var(--c-petal-200)" /><Butterfly x={1120} y={330} s={1.1} c="var(--c-lemon-100)" /></>}</svg>
      <ul class="gs-bed" role="list" aria-label="Our garden">
        {SPOTS.map(([x, back], i) => ({ x, back, i })).sort((a, b) => b.back - a.back || a.i - b.i).map(({ x, back, i }) => {
          const word = made[i]?.w;
          return (
            <li key={i} class={`gs-spot ${back ? 'is-back' : ''}`} style={{ '--x': `${x}%`, '--i': i }}>
              {word ? (
                <button type="button" class={`gs-flower ${heard === word ? 'is-heard' : ''}`} aria-label={word} onClick={() => { say(word); setHeard(word); }} onAnimationEnd={(e) => e.animationName === 'gs-wiggle' && setHeard(null)}>
                  <svg viewBox="0 0 140 190" aria-hidden="true"><Flower kind={g.kinds[i]} color={g.colors[i]} /></svg>
                  <span class="gs-tag">{word}</span>
                </button>
              ) : (
                <svg class="gs-sprout" viewBox="0 0 80 56" aria-hidden="true">
                  <path d="M8 50c4-18 60-18 64 0-12 5-52 5-64 0z" fill="var(--c-peach-100)" {...LINE} />
                  <path d="M40 38V24" fill="none" {...LINE} stroke-width="5" />
                  <path d="M40 26C26 26 18 18 16 6c14 0 24 8 24 20zM40 26c12 0 20-7 22-17-13 0-22 6-22 17z" fill="var(--c-mint-300)" {...LINE} />
                </svg>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
