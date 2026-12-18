// scramble: the letters of a word are mixed up, and a picture shows what it is. She types the word; the tiles are her
// clue. An answer she cannot type (lib/typed.js) is built from the tiles instead: Scramble Tiles. The answer word's graphemes (a digraph shares one tile) are shuffled so they never spell
// the answer, a real word or a rude word; a picture clue helps. She taps tiles into the slots left to right; a
// placed tile taps back out. Play.jsx plays the item's `chain` next (every scramble ends in a chain).
import { useMemo, useRef, useState } from 'preact/hooks';
import { useGame, GameFrame, usePlayer } from './GameFrame.jsx';
import { useHintSteps } from './parts.jsx';
import { scramble } from './shuffle.js';
import { sayAndWait } from '../lib/audio.js';
import { tilesOf, spansOf, trickyOf } from '../components/reading/graphemes.js';
import { soundOut } from '../components/reading/sounds.js';
import { isTyped } from '../lib/typed.js';
import { useTyping } from '../components/typing/useTyping.js';
import { Keyboard } from '../components/typing/Keyboard.jsx';
import { TypeSlots } from '../components/typing/TypeSlots.jsx';

export default function Scramble(props) {
  return isTyped(props.item) ? <Type {...props} /> : <Tiles {...props} />;
}

/** The answer's tiles in order, and the same tiles shuffled. */
function useTray(item) {
  const { isReal } = usePlayer();
  return useMemo(() => {
    const goal = tilesOf(item.answer, item.graphemes);
    return { goal, tray: fromBuild(item.tiles, goal) ?? scramble(goal.map((t, i) => ({ ...t, id: i })), item.answer, { isReal }) };
  }, [item]);
}

function Type({ item, onResult, hint, onNext }) {
  const { tray } = useTray(item);
  const f = useGame({ item, onResult, hint, onNext, prompt: 'The letters are mixed up. Type the word!', totalWords: 1, typed: true });
  const t = useTyping(f, item, { grow: true });
  return (
    <GameFrame f={f} keys={<Keyboard t={t} waiting={f.locked} />}>
      <div class="game-panel typing-mixed">
        {item.picture && <span class="game-emoji game-scramble-pic" aria-hidden="true">{item.picture}</span>}
        <div class="game-tiles" dir="ltr">
          {tray.map((x) => <span key={x.id} class="game-tile">{x.text}</span>)}
        </div>
      </div>
      <TypeSlots f={f} t={t} />
    </GameFrame>
  );
}

function Tiles({ item, onResult, hint, onNext }) {
  const answer = item.answer;
  const { goal, tray } = useTray(item);
  const spans = useMemo(() => spansOf(answer, item.graphemes), [answer]);
  const tricky = item.tricky ?? trickyOf(spans);
  const [placed, setPlaced] = useState([]); // tray ids, in slot order
  const [litSlots, setLitSlots] = useState(null);
  const slotsRef = useRef(null);
  const f = useGame({ item, onResult, hint, onNext, prompt: 'Put the tiles in order!', totalWords: 1 });

  useHintSteps(f, {
    clear: () => { setLitSlots(null); },
    sound: (alive) => {
      setPlaced([]);
      return soundOut(answer, spans, {
        alive,
        onLight: (k) => setLitSlots(k === null ? null : new Set(goal.map((t, i) => (t.span === k ? i : -1)).filter((i) => i >= 0))),
      });
    },
    model: async (alive) => {
      setPlaced([]);
      await sayAndWait(answer, { rate: 0.8 });
      if (alive()) f.speak('Tap the tiles with me!');
    },
  });

  // while modelling, the tile that belongs in the next empty slot pulses; other tiles wait
  const nextNeeded = goal[placed.length]?.text.toLowerCase();
  const targetId = f.step >= 3 ? tray.find((t) => !placed.includes(t.id) && t.text.toLowerCase() === nextNeeded)?.id : null;

  async function put(t) {
    if (f.locked || placed.includes(t.id)) return;
    if (f.step >= 3 && t.id !== targetId) return;
    const next = [...placed, t.id];
    setPlaced(next);
    if (next.length < goal.length) return;
    const word = next.map((id) => tray.find((x) => x.id === id).text).join('');
    if (word.toLowerCase() === answer.toLowerCase()) {
      f.right('word', { el: slotsRef.current, word: answer });
    } else {
      await f.wrong('word');
      setPlaced([]);
    }
  }
  const takeBack = (id) => !f.locked && f.step < 3 && setPlaced(placed.filter((x) => x !== id));

  const done = f.phase === 'celebrate' || f.phase === 'done';
  return (
    <GameFrame f={f}>
      <div class="game-panel game-scramble-panel">
        {item.picture && <span class="game-emoji game-scramble-pic" aria-hidden="true">{item.picture}</span>}
        <div ref={slotsRef} class={`game-tiles game-slots ${f.wrongKey ? 'is-muddled' : ''}`} dir="ltr">
          {goal.map((_, i) => {
            const id = placed[i];
            const t = id === undefined ? null : tray.find((x) => x.id === id);
            const lit = litSlots?.has(i);
            return t ? (
              <button key={i} type="button" class={`game-tile game-tile-btn ${done ? 'is-gold' : ''}`} aria-label={`take back ${t.text}`} onClick={() => takeBack(id)}>{t.text}</button>
            ) : (
              <span key={i} class={`game-tile game-slot ${lit ? 'is-lit' : ''}`} aria-hidden="true" />
            );
          })}
        </div>
      </div>
      <div class={`game-choices game-graphemes game-n-${tray.length}`}>
        {tray.map((t) => {
          const used = placed.includes(t.id);
          const glow = f.step === 1 && !!tricky && spans[t.span]?.g === tricky;
          return (
            <button
              key={t.id} type="button" data-choice={t.text}
              class={`game-choice game-grapheme ${used ? 'is-used' : ''} ${glow ? 'is-glow' : ''} ${t.id === targetId ? 'is-target' : ''}`}
              aria-label={t.text} disabled={used} onClick={() => put(t)}
            >
              <span class="reading-text reading-xl" dir="ltr" lang="en">{t.text}</span>
            </button>
          );
        })}
      </div>
    </GameFrame>
  );
}

// The build's safe shuffled order (item.tiles, grapheme tokens), matched onto the goal tiles; null when a token is not
// one tile on screen (a split digraph such as a_e), and then the client-side scramble() is used.
function fromBuild(tokens, goal) {
  if (!Array.isArray(tokens) || tokens.length !== goal.length) return null;
  const free = goal.map((t, i) => ({ ...t, id: i }));
  const out = [];
  for (const tok of tokens) {
    const text = String(tok).replace(/^-|-$/g, '');
    const k = free.findIndex((t) => t.text.toLowerCase() === text.toLowerCase());
    if (k < 0) return null;
    out.push(free.splice(k, 1)[0]);
  }
  return out;
}
