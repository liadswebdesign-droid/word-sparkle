// Guess My Word's screen. Two roles, each from the side of r.me: the chooser taps a picture word and one to three clues for
// it; the guesser sees the clues and fills one box per letter tile. Rules: src/play/guess.js. Contract: ../views.js.
//
// THE SECRET: while she guesses, nothing here draws the word, not in an aria label either. Her screen is made from
// puzzle(state) alone; the word appears when it is found.
import { useEffect, useRef, useState } from 'preact/hooks';
import { check, cluesOf, guesserOf, pictureOf, puzzle, SEND_MAX, TRAY } from '../../../play/guess.js';
import { LINES } from '../../../play/lines.js';
import { play } from '../../../lib/sfx.js';
import { Twinkle } from '../../Icon.jsx';
import { SpeakerIcon } from '../../../games/GameFrame.jsx';
import { SceneBg } from '../../scene/SceneBg.jsx';
import { soundClip, soundOf } from '../../reading/sounds.js';
import { Pic, Tile, Tray, useDrag } from '../parts.jsx';

export const id = 'guess';
export const tint = 'var(--c-peach-100)';
export const ownCard = true;
export const showMs = 2600;
export const cheerMs = 1600;

const L = LINES.guess;
const RETURN_MS = 620;
const FILL_MS = 520; // the friend lays a tile

export const turn = ({ state }) => ({ line: state.sent ? L.find : L.pick });
export const reply = () => L.thanks;
export const watchMs = (state) => (state.last.type === 'fill' ? 500 + FILL_MS * state.last.use.length : 0);
export function hints({ of, step, memo }) {
  if (of.own) return { line: memo.card == null ? L.hintPick : L.hintClues };
  return step === 1 ? { line: L.hintFirst, say: [L.hintFirst, { text: soundOf({ g: of.first }, of.w) ?? of.first, clip: soundClip({ g: of.first }, of.w) }] } : { line: L.hintWord, say: [L.hintWord, of.w] };
}

export default function View({ r }) {
  const { state, data, me, phase } = r;
  const { last } = state;
  const key = state.made.length;
  if (phase === 'cheer' || phase === 'show') return <Found key={`f${key}`} w={last.w} data={data} say={r.say} />;
  if (phase === 'watch') return <Friend key="friend" r={r} w={last.w} pics={last.pics} tiles={last.use.map((i) => last.tray.split('-')[i])} />;
  const guessing = guesserOf(state) === me;
  if (state.sent) return guessing ? <Solve key={`s${key}`} r={r} /> : <Friend key="friend" r={r} w={state.cards[state.sent.card].w} pics={state.sent.pics} boxes={puzzle(state, data).boxes} />;
  return guessing ? <Secret /> : <Choose key={`c${key}`} r={r} />;
}

const Clues = ({ pics }) => (
  <ul class="gw-clues" role="list" aria-label="Clues">
    {pics.map((p, i) => <li key={p} class="gw-clue" style={{ '--i': i }}><Pic pic={p} /></li>)}
  </ul>
);

/** The friend is picking a word: three cards, face down. */
const Secret = () => (
  <div class="gw is-waiting">
    <ul class="gw-cards" role="list" aria-label="Secret cards">
      {[0, 1, 2].map((i) => <li key={i} class="gw-back" style={{ '--i': i }}><Twinkle size={72} /></li>)}
    </ul>
  </div>
);

function Choose({ r }) {
  const { state, data, mine, hint } = r;
  const [card, setCard] = useState(null);
  const [send, setSend] = useState([]);
  useEffect(() => { r.memo.card = null; }, []);
  const six = card === null ? null : cluesOf(state, data, card);
  const helped = hint.step > 0 && mine && six ? six.own : [];
  const take = (i) => {
    if (!mine) return;
    const { w } = state.cards[i];
    play('tap');
    if (card === null) r.speak(L.clues, [w, L.clues], [L.clues]); // the first pick: what comes next
    else r.say(w);
    if (i === card) return;
    setCard(i);
    setSend([]);
    r.memo.card = i;
  };
  const clue = (i) => {
    if (!mine) return;
    play(send.includes(i) ? 'tap' : 'pop');
    setSend(send.includes(i) ? send.filter((x) => x !== i) : [...send, i].slice(-SEND_MAX)); // a fourth takes the first one's place
  };
  return (
    <div class="gw is-choosing">
      <ul class="gw-cards" role="list" aria-label="Pick a word">
        {state.cards.map((c, i) => (
          <li key={c.w} style={{ '--i': i }}>
            <button type="button" class={`gw-card ${card === i ? 'is-picked' : ''} ${card !== null && card !== i ? 'is-aside' : ''} ${hint.step && card === null && mine ? 'is-called' : ''}`} aria-label={c.w} aria-pressed={card === i} onClick={() => take(i)}>
              <Pic pic={pictureOf(data, c.w).pic} />
              <span class="gw-word"><i aria-hidden="true"><SpeakerIcon /></i>{c.w}</span>
            </button>
          </li>
        ))}
      </ul>
      <Tray r={r} ready={send.length > 0} onDone={() => r.send({ type: 'clue', card, send })}>
          {Array.from({ length: 6 }, (_, i) => (
            <span key={`${card}:${i}`} class="play-slot">
              {six && (
                <button type="button" class={`gw-pick ${send.includes(i) ? 'is-picked' : ''} ${helped.includes(i) && !send.includes(i) ? 'is-hinted' : ''}`} style={{ '--i': i }} aria-label={`clue ${i + 1}`} aria-pressed={send.includes(i)} onClick={() => clue(i)}>
                  <Pic pic={six.pics[i]} />
                  {send.includes(i) && <Twinkle size={30} />}
                </button>
              )}
            </span>
          ))}
      </Tray>
    </div>
  );
}

function Solve({ r }) {
  const { state, data, mine, hint } = r;
  const [p] = useState(() => puzzle(state, data));
  const [slots, setSlots] = useState(() => Array(p.boxes).fill(null)); // which tile lies in each box
  const [kept, setKept] = useState([]); // boxes that are right and stay
  const [wobble, setWobble] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  const full = slots.every((x) => x !== null);
  /** Leaves the right tiles where they are; the others drift back. */
  const keep = (right) => {
    setKept(slots.map((_, k) => k).filter((k) => right[k]));
    setSlots(slots.map((i, k) => (right[k] ? i : null)));
  };
  useEffect(() => { // a hint clears what is in its way
    if (hint.step && hint.of.use) keep(slots.map((i, k) => i !== null && p.tiles[i] === p.tiles[hint.of.use[k]]));
  }, [hint.tick]);

  const put = (i, k) => {
    if (k < 0 || kept.includes(k)) return false;
    setSlots(slots.map((x, j) => (j === k ? i : x === i ? null : x)));
    play('pop');
    return true;
  };
  const takeBack = (i) => {
    if (!slots.includes(i)) return false;
    setSlots(slots.map((x) => (x === i ? null : x)));
    play('tap');
    return true;
  };
  const bind = useDrag({
    on: mine && !wobble,
    tap: (i) => (slots.includes(i) ? takeBack(i) : put(i, slots.indexOf(null))),
    drop: (i, to) => (to === 'tray' ? takeBack(i) : to[0] === 'b' && put(i, Number(to.slice(1)))),
  });

  function done() {
    const seen = check(state, slots, data);
    if (seen.ok) return void r.send({ type: 'fill', use: slots });
    r.wrong(seen.why);
    setWobble(seen.right);
    timer.current = setTimeout(() => {
      setWobble(false);
      keep(seen.right);
    }, RETURN_MS);
  }

  // hint 1: the first letter; hint 2: every tile of the word still to lay
  const need = mine && hint.of?.use ? hint.of.use.map((i) => p.tiles[i]) : [];
  const lit = [];
  need.forEach((t, k) => {
    if (slots[k] !== null || (hint.step === 1 && k > 0)) return;
    const i = p.tiles.findIndex((x, j) => x === t && !slots.includes(j) && !lit.includes(j));
    if (i >= 0) lit.push(i);
  });
  return (
    <div class="gw is-solving">
      <Clues pics={p.pics} />
      <div class="gw-boxes" style={{ '--n': p.boxes }} role="group" aria-label={`${p.boxes} boxes`}>
        {slots.map((i, k) => (
          <div key={k} class={`gw-box ${i === null && hint.step && k === 0 && need.length ? 'is-ghost' : ''}`} data-drop={i === null ? `b${k}` : undefined}>
            {i !== null && (kept.includes(k)
              ? <span class={`play-tile is-kept is-n${p.tiles[i].length}`}><span>{p.tiles[i]}</span></span>
              : <Tile t={p.tiles[i]} class={`is-laid ${wobble && !wobble[k] ? 'is-muddled' : ''}`} label={`take back ${p.tiles[i]}`} {...bind(i)} />)}
            {i === null && hint.step > 0 && k === 0 && need.length > 0 && <b>{need[0]}</b>}
          </div>
        ))}
      </div>
      <Tray r={r} ready={full && !wobble} onDone={done}>
        {Array.from({ length: TRAY }, (_, i) => (
          <span key={i} class="play-slot">
            {!slots.includes(i) && <Tile t={p.tiles[i]} class={lit.includes(i) ? 'is-hinted' : ''} {...bind(i)} />}
          </span>
        ))}
      </Tray>
    </div>
  );
}

/** The friend guesses her word: her card and her clues, and the boxes filling tile by tile. */
function Friend({ r, w, pics, boxes, tiles }) {
  useEffect(() => {
    if (!tiles) return undefined;
    const all = tiles.map((_, i) => setTimeout(() => play('tap'), 250 + FILL_MS * i));
    return () => all.forEach(clearTimeout);
  }, [!!tiles]);
  return (
    <div class="gw is-watching">
      <div class="gw-mine">
        <button type="button" class="gw-card is-small" aria-label={w} onClick={() => r.say(w)}>
          <Pic pic={pictureOf(r.data, w).pic} />
          <span class="gw-word">{w}</span>
        </button>
        <Clues pics={pics} />
      </div>
      <div class="gw-boxes is-friend" style={{ '--n': tiles?.length ?? boxes }} role="group" aria-label="The friend's boxes">
        {Array.from({ length: tiles?.length ?? boxes }, (_, k) => (
          <div key={k} class="gw-box">{tiles && <span class={`play-tile is-friend is-n${tiles[k].length}`} style={{ animationDelay: `${250 + FILL_MS * k}ms` }}><span>{tiles[k]}</span></span>}</div>
        ))}
      </div>
    </div>
  );
}

function Found({ w, data, say }) {
  return (
    <div class="gw is-found">
      <button type="button" class="gw-found" aria-label={w} onClick={() => say(w)}>
        {[0, 1, 2, 3, 4, 5].map((i) => <i key={i} class="gw-ray" style={{ '--i': i }} aria-hidden="true"><Twinkle size={46} /></i>)}
        <Pic pic={pictureOf(data, w).pic} />
        <span class="gw-foundword">{w}</span>
      </button>
    </div>
  );
}

/** The four words with their pictures. */
export function Party({ state, r }) {
  return (
    <ul class="gw-cards gw-partycards" role="list">
      {state.made.map(({ w }, i) => (
        <li key={i} style={{ '--i': i }}>
          <button type="button" class="gw-card is-done" aria-label={w} onClick={() => r.say(w)}><Pic pic={pictureOf(r.data, w).pic} /><span class="gw-word">{w}</span></button>
        </li>
      ))}
    </ul>
  );
}

export const Backdrop = () => <SceneBg scene="magic-school" badge={false} />;

export function Art() {
  const line = { stroke: 'var(--c-line)', 'stroke-width': 4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };
  const box = (x, t) => (
    <g>
      <rect x={x} y="138" width="42" height="42" rx="12" fill={t ? 'var(--c-cloud)' : 'var(--c-lilac-100)'} {...line} stroke-width="3.500" stroke-dasharray={t ? undefined : '7 7'} />
      {t && <text x={x + 21} y={160} text-anchor="middle" dominant-baseline="central" font-family="Andika, system-ui, sans-serif" font-size="28" fill="var(--c-ink)">{t}</text>}
    </g>
  );
  return (
    <svg viewBox="0 0 200 190" aria-hidden="true" focusable="false">
      <rect x="18" y="20" width="70" height="94" rx="16" fill="var(--c-lilac-300)" {...line} transform="rotate(-11 53 67)" />
      <rect x="112" y="20" width="70" height="94" rx="16" fill="var(--c-lilac-300)" {...line} transform="rotate(11 147 67)" />
      <rect x="58" y="6" width="84" height="114" rx="20" fill="var(--c-cream)" {...line} />
      <path d="M76 62c0-13 11-22 24-22s24 9 24 22-11 24-24 24-24-11-24-24zM80 48l-3-20 16 12M120 48l3-20-16 12" fill="var(--c-peach-100)" {...line} />
      <path d="M80 47l-3-19 15 11zM120 47l3-19-15 11z" fill="var(--c-peach-100)" {...line} />
      <circle cx="91" cy="61" r="3.500" fill="var(--c-line)" /><circle cx="109" cy="61" r="3.500" fill="var(--c-line)" />
      <path d="M100 67v4M100 71c-3 4-7 3-8 1M100 71c3 4 7 3 8 1" fill="none" {...line} stroke-width="3" />
      {box(30, 'c')}{box(79)}{box(128, 't')}
    </svg>
  );
}
