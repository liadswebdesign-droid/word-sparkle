// Rhyme Ping-Pong's screen: a table, two paddles, a ball that carries a word, four word cards, and a string of twelve
// lights that the two of them light together. Each card has two parts: the word (tapping it is the answer) and a lilac foot
// with a speaker (only says it). Rules: src/play/rhyme.js. Contract: ../views.js.
import { useEffect, useRef, useState } from 'preact/hooks';
import { HITS, isNewRhyme, isRhyme, rimeAt, RUN } from '../../../play/rhyme.js';
import { LINES } from '../../../play/lines.js';
import { preloadVoice } from '../../../lib/audio.js';
import { play } from '../../../lib/sfx.js';
import { SpeakerIcon } from '../../../games/GameFrame.jsx';
import { SceneBg } from '../../scene/SceneBg.jsx';

export const id = 'rhyme';
export const tint = 'var(--c-sky-300)';
export const ownCard = true;
export const showMs = 1500; // at least as long as the ball flies
export const cheerMs = 1500;
export const watchMs = () => 800; // the friend's card is seen before the ball flies
const WOBBLE_MS = 700;

const L = LINES.rhyme;
/** The ball waits for her, so only a new rhyme is said again: the friend has just said the word it brings. */
export const turn = ({ state }) => ({ line: L.which, say: isNewRhyme(state) ? [state.ball] : [], again: [L.which, state.ball] });
export const praise = ({ state }) => [RUN - 1, 0].includes(state.made.length % RUN); // the second hit of each in a rhyme
export const sound = ({ state }) => (state.made.length % RUN === 0 ? 'burst' : 'hop');
/** An ending as a voice without a recording reads it right. */
const SAY = { one: 'own', own: 'oun', ie: 'eye', ove: 'uv', ind: 'eyend', ear: 'eer', other: 'uther' };
export function hints({ state, data, of, step }) {
  if (step === 2) return { line: L.hintCard, say: [L.hintCard, state.cards[of.card]] };
  const { sound: end } = data.rhymes.find((f) => f.words.includes(of.w));
  return { line: L.hintEnd, say: [L.hintEnd, { text: SAY[end] ?? end, clip: `r:${end}` }, of.w] };
}

export default function View({ r }) {
  const { state, data, me, mine, phase, hint } = r;
  const { last, made } = state;
  const [shy, setShy] = useState(null); // { card, n }: a card that does not rhyme wobbles
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => { if (state.cards) preloadVoice([state.ball, ...state.cards]); }, [made.length]);

  const flown = phase === 'cheer' || phase === 'show'; // the hit is made: its ball is on the way
  const past = flown || phase === 'watch'; // the cards it was chosen from are still there
  const side = phase === 'watch' ? last.seat : flown ? 1 - last.seat : made.length % 2;
  const word = phase === 'watch' ? last.from : flown ? last.words[0] : state.ball;
  const cards = past ? last.cards : state.cards;
  const run = Math.floor((past ? made.length - 1 : made.length) / RUN);
  const flights = phase === 'watch' ? made.length - 1 : made.length;
  const rime = hint.step > 0 && mine ? rimeAt(word, data) : null;

  function tap(i) {
    if (!mine) return;
    if (isRhyme(state, i)) return void r.send({ type: 'hit', card: i });
    play('oops');
    r.say(cards[i]);
    clearTimeout(timer.current);
    setShy({ card: i, n: (shy?.n ?? 0) + 1 });
    timer.current = setTimeout(() => setShy(null), WOBBLE_MS);
  }

  return (
    <div class="rp" style={{ '--run': `var(--run-${run % 3})` }}>
      <Lights on={flown || phase === 'watch' ? flights : made.length} />
      <div class="rp-court">
        <Table />
        <Paddle side="them" swing={flown && last.seat !== me ? flights : 0} />
        <Paddle side="me" swing={flown && last.seat === me ? flights : 0} />
        <div class={`rp-ball ${side === me ? 'is-mine' : 'is-theirs'} ${flights ? '' : 'is-first'}`}>
          <div key={flights} class={`rp-arc ${flown ? 'is-flying' : ''}`}>
            <button type="button" class={`rp-bubble ${flown ? 'is-read' : ''}`} aria-label={word} onClick={() => r.say(word)}>
              <i aria-hidden="true" />
              <span key={word} class="rp-word">{rime === null ? word : <>{word.slice(0, rime)}<em>{word.slice(rime)}</em></>}</span>
            </button>
          </div>
        </div>
      </div>
      <ul key={`${run}:${past ? made.length - 1 : made.length}`} class={`rp-cards ${mine ? '' : 'is-resting'}`} role="list" aria-label="Which one rhymes?">
        {cards.map((w, i) => (
          <li key={w} class={`rp-card ${past && i === last.card ? 'is-hit' : ''} ${shy?.card === i ? 'is-shy' : ''} ${mine && hint.step === 2 && i === hint.of.card ? 'is-hinted' : ''} ${w.length > 6 ? 'is-long' : ''}`} style={{ '--i': i }}>
            <button type="button" class="rp-pick" aria-disabled={!mine} onClick={() => tap(i)}>{w}</button>
            <button type="button" class="rp-ear" aria-label={`hear ${w}`} onClick={() => r.say(w)}><SpeakerIcon /></button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Twelve lights on a string, four to a rhyme: a picture of how far the two of them are. */
function Lights({ on }) {
  return (
    <div class="rp-lights" role="img" aria-label="Our string of lights">
      <svg viewBox="0 0 600 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 6Q100 38 200 10Q300 38 400 10Q500 38 600 6" fill="none" stroke="var(--c-line)" stroke-width="4" vector-effect="non-scaling-stroke" /></svg>
      {Array.from({ length: HITS }, (_, i) => {
        const x = (i + 0.5) / HITS;
        const t = (x * 3) % 1;
        return <span key={i} class={`rp-light ${i < on ? 'is-on' : ''}`} style={{ left: `${x * 100}%`, '--drop': 4 * t * (1 - t), '--run': `var(--run-${Math.floor(i / RUN)})` }} />;
      })}
    </div>
  );
}

const line = { stroke: 'var(--c-line)', 'stroke-width': 4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };
const Table = () => (
  <svg class="rp-table" viewBox="0 0 640 170" aria-hidden="true">
    <ellipse cx="320" cy="158" rx="270" ry="11" fill="rgb(74 43 94 / 0.14)" />
    <path d="M112 96v58M528 96v58M196 96v44M444 96v44" {...line} stroke-width="16" /><path d="M112 96v58M528 96v58M196 96v44M444 96v44" stroke="var(--c-lilac-300)" stroke-width="8" stroke-linecap="round" />
    <path d="M30 88h580v12a12 12 0 0 1-12 12H42a12 12 0 0 1-12-12z" fill="#7cc9ab" {...line} />
    <path d="M110 26h420q8 0 13 6l62 50q8 10-6 10H41q-14 0-6-10l62-50q5-6 13-6z" fill="var(--c-mint-300)" {...line} />
    <path d="M122 36h396l52 46H70z" fill="none" stroke="var(--c-cloud)" stroke-width="5" stroke-linejoin="round" /><path d="M96 59h448" stroke="var(--c-cloud)" stroke-width="4" />
    <path d="M320 4v88" {...line} stroke-width="9" /><path d="M297 12h46v70h-46z" fill="rgb(255 255 255 / 0.72)" {...line} stroke-width="3.500" />
    <path d="M297 30h46M297 47h46M297 64h46M309 12v70M320 12v70M331 12v70" stroke="var(--c-lilac-300)" stroke-width="2" /><path d="M295 12h50" stroke="var(--c-cloud)" stroke-width="7" stroke-linecap="round" />
  </svg>
);
const PaddleShape = ({ fill }) => (
  <>
    <path d="M42 78h16l5 44a13 13 0 0 1-26 0z" fill="var(--c-peach-100)" {...line} />
    <path d="M50 6c27 0 43 18 43 40 0 24-19 38-32 40H39C26 84 7 70 7 46 7 24 23 6 50 6z" fill={fill} {...line} />
    <path d="M24 72q26 12 52 0" fill="none" {...line} stroke-width="3.500" /><path d="M22 36c3-9 10-14 18-15" fill="none" stroke="rgb(255 255 255 / 0.65)" stroke-width="6" stroke-linecap="round" />
  </>
);
const Paddle = ({ side, swing }) => (
  <svg key={swing} class={`rp-paddle is-${side} ${swing ? 'is-swinging' : ''}`} viewBox="0 0 100 140" aria-hidden="true"><PaddleShape fill={side === 'me' ? 'var(--c-lilac-300)' : 'var(--c-petal-200)'} /></svg>
);

/** The three rhymes of the round, each with its four words. */
export function Party({ state, r }) {
  const [heard, setHeard] = useState(null);
  return (
    <div class="rp-party">
      <Lights on={HITS} />
      <ul class="rp-families" role="list">
        {state.plan.map((p, k) => (
          <li key={p.sound} style={{ '--run': `var(--run-${k})`, '--i': k }}>
            {state.made.slice(k * RUN, (k + 1) * RUN).map(({ w }, i) => (
              <button key={i} type="button" class={`rp-said ${heard === w ? 'is-heard' : ''}`} onClick={() => { setHeard(w); r.say(w); }}>{w}</button>
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
}

export const Backdrop = () => <SceneBg scene="town" badge={false} />;

export function Art() {
  const word = (x, y, t) => (
    <g>
      <rect x={x} y={y} width="74" height="40" rx="13" fill="var(--c-cloud)" {...line} stroke-width="3.500" />
      <text x={x + 37} y={y + 20} text-anchor="middle" dominant-baseline="central" font-family="Andika, system-ui, sans-serif" font-size="28" fill="var(--c-ink)">{t}</text>
    </g>
  );
  return (
    <svg viewBox="0 0 200 190" aria-hidden="true" focusable="false">
      <svg x="-4" y="46" width="94" height="132" viewBox="0 0 100 140"><g transform="rotate(-14 50 70)"><PaddleShape fill="var(--c-petal-200)" /></g></svg>
      <svg x="110" y="46" width="94" height="132" viewBox="0 0 100 140"><g transform="rotate(14 50 70)"><PaddleShape fill="var(--c-lilac-300)" /></g></svg>
      <path d="M44 48C70 4 130 4 156 48" fill="none" stroke="var(--c-cloud)" stroke-width="6" stroke-dasharray="1 15" stroke-linecap="round" />
      <circle cx="100" cy="30" r="22" fill="var(--c-lemon-100)" {...line} /><path d="M87 26c2-5 6-8 11-8" fill="none" stroke="var(--c-cloud)" stroke-width="5" stroke-linecap="round" />
      {word(8, 84, 'cat')}{word(118, 84, 'hat')}
    </svg>
  );
}
