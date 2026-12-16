// Word Garden's screen: the seven shared letters, the row a word is built in, and the garden itself behind everything
// (GardenScene.jsx). Tap letters in order or drag them into the row; a letter in the row taps back. Rules:
// src/play/garden.js. Contract: components/play/views.js.
import { useEffect, useRef, useState } from 'preact/hooks';
import { check, TILES } from '../../../play/garden.js';
import { createRng, shuffled } from '../../../play/rng.js';
import { play } from '../../../lib/sfx.js';
import { RoundButton } from '../../RoundButton.jsx';
import { PlayIcon, Tile, Tray, useDrag } from '../parts.jsx';
import { Flower, GardenScene } from '../GardenScene.jsx';

export const id = 'garden';
export const tint = 'var(--c-mint-300)';
export const ownWords = true; // every word stands in the garden, on its flower

const RETURN_MS = 620;

export default function View({ r }) {
  const { state, data, mine, hint } = r;
  const [row, setRow] = useState({ for: state, use: [] });
  const use = row.for === state ? row.use : [];
  const setUse = (list) => setRow({ for: state, use: list });
  const [order, setOrder] = useState(() => [...Array(TILES).keys()]); // how her tray shows the shared letters
  const [wobble, setWobble] = useState(false);
  const mixes = useRef(0);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => setWobble(false), [state]);
  useEffect(() => { if (hint.step) setUse([]); }, [hint.tick]);

  const add = (i, x) => {
    const rest = use.filter((k) => k !== i);
    const tiles = [...document.querySelectorAll('.wg-row [data-tile]')].filter((el) => Number(el.dataset.tile) !== i);
    const before = x === undefined ? rest.length : tiles.filter((el) => { const b = el.getBoundingClientRect(); return b.left + b.width / 2 < x; }).length;
    setUse([...rest.slice(0, before), i, ...rest.slice(before)]);
    play('pop');
    return true;
  };
  const takeBack = (i) => {
    setUse(use.filter((k) => k !== i));
    play('tap');
    return true;
  };
  const bind = useDrag({
    on: mine && !wobble,
    tap: (i) => (use.includes(i) ? takeBack(i) : add(i)),
    drop: (i, to, x) => (to === 'row' ? add(i, x) : to === 'tray' && use.includes(i) && takeBack(i)),
  });

  function done() {
    if (wobble) return;
    const why = check(state, use.map((i) => state.tiles[i]).join(''), data);
    if (why === 'ok') return void r.send({ type: 'grow', use });
    r.wrong(why);
    setWobble(true);
    timer.current = setTimeout(() => { setWobble(false); setUse([]); }, RETURN_MS);
  }

  const help = hint.of && mine ? hint.of.use : [];
  const ghosts = hint.step === 2 ? help.slice(use.length) : [];
  return (
    <div class="wg">
      <div class={`wg-row ${mine ? '' : 'is-resting'}`} data-drop="row" aria-label="Your word">
        {use.map((i) => <Tile key={i} t={state.tiles[i]} class={`is-laid ${wobble ? 'is-muddled' : ''}`} label={`take back ${state.tiles[i]}`} {...bind(i)} />)}
        {ghosts.map((i) => <span key={`g${i}`} class="wg-gap is-ghost"><b>{state.tiles[i]}</b></span>)}
        {!ghosts.length && Array.from({ length: Math.max(1, 3 - use.length) }, (_, k) => <span key={`e${k}`} class="wg-gap" />)}
      </div>
      <Tray r={r} ready={use.length > 0 && !wobble} onDone={done}
        left={<RoundButton class={`play-tool ${mine ? '' : 'is-off'}`} label="Mix the letters" onClick={() => { play('tap'); setOrder(shuffled(createRng(`mix${state.look}:${++mixes.current}`), order)); }}><PlayIcon name="mix" size={36} /></RoundButton>}>
        {order.map((i) => (
          <span key={i} class="play-slot">
            {!use.includes(i) && <Tile t={state.tiles[i]} class={hint.step && help.includes(i) ? 'is-hinted' : ''} {...bind(i)} />}
          </span>
        ))}
      </Tray>
    </div>
  );
}

export const Backdrop = ({ state, r, party }) => <GardenScene look={state.look} made={state.made} party={party} say={r.say} />;

export function Art() {
  const tag = (x, y, t) => (
    <g>
      <rect x={x} y={y} width="40" height="36" rx="11" fill="var(--c-cloud)" stroke="var(--c-line)" stroke-width="3.500" />
      <text x={x + 20} y={y + 18} text-anchor="middle" dominant-baseline="central" font-family="Andika, system-ui, sans-serif" font-size="26" fill="var(--c-ink)">{t}</text>
    </g>
  );
  return (
    <svg viewBox="0 0 200 190" aria-hidden="true" focusable="false">
      <path d="M8 150C40 118 160 118 192 150v22a14 14 0 0 1-14 14H22a14 14 0 0 1-14-14z" fill="var(--c-leaf-100)" stroke="var(--c-line)" stroke-width="4" stroke-linejoin="round" />
      <svg x="4" y="14" width="84" height="114" viewBox="0 0 140 190"><Flower kind={1} color={2} /></svg>
      <svg x="112" y="14" width="84" height="114" viewBox="0 0 140 190"><Flower kind={3} color={1} /></svg>
      <svg x="50" y="0" width="100" height="136" viewBox="0 0 140 190"><Flower kind={0} color={0} /></svg>
      {tag(34, 142, 's')}{tag(80, 142, 'u')}{tag(126, 142, 'n')}
    </svg>
  );
}
