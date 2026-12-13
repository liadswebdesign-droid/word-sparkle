// chain: Word Chains / Spell Ladder (McCandliss). The current word is shown as grapheme tiles; one tile (the slot)
// must change to make the next word, which the companion names ("Now make shop!"). She picks the new grapheme from
// three tiles. Every word she builds glows gold and joins the ladder; one ladder for the whole item (ladder.js).
import { useMemo, useState } from 'preact/hooks';
import { useGame, GameFrame, usePlayer } from './GameFrame.jsx';
import { useHintSteps } from './parts.jsx';
import { arrange, RUDE } from './shuffle.js';
import { sayAndWait } from '../lib/audio.js';
import { ReadingText } from '../components/reading/ReadingText.jsx';
import { tilesOf, spansOf } from '../components/reading/graphemes.js';
import { soundOut } from '../components/reading/sounds.js';

const VOWEL_POOL = ['a', 'e', 'i', 'o', 'u'];
const CONS_POOL = ['b', 'c', 'd', 'f', 'g', 'h', 'l', 'm', 'n', 'p', 'r', 's', 't'];
const DIGRAPH_POOL = ['sh', 'ch', 'th', 'wh', 'ck', 'ng'];

/**
 * The one-slot change from word a to word b: { tiles, from, to, slotStart, slotEnd } where tiles[slotStart..slotEnd)
 * are replaced by the letters `to`. Works at tile level, so a digraph is swapped whole (ship -> chip).
 */
export function chainStep(a, b, graphemesA) {
  const tiles = tilesOf(a, graphemesA);
  const A = a.toLowerCase();
  const B = b.toLowerCase();
  let p = 0;
  while (p < A.length && p < B.length && A[p] === B[p]) p++;
  let s = 0;
  while (s < A.length - p && s < B.length - p && A[A.length - 1 - s] === B[B.length - 1 - s]) s++;
  let start = p;
  let end = A.length - s;
  // widen to whole tiles
  let slotStart = tiles.findIndex((t) => t.end > start);
  if (slotStart < 0) slotStart = tiles.length;
  if (end > start) {
    let slotEnd = tiles.findIndex((t) => t.start >= end);
    if (slotEnd < 0) slotEnd = tiles.length;
    start = tiles[slotStart].start;
    end = tiles[slotEnd - 1].end;
    return { tiles, from: a.slice(start, end), to: b.slice(start, b.length - (a.length - end)), slotStart, slotEnd };
  }
  // pure insertion (cap -> cape): an empty slot before tile slotStart, or inside one
  if (slotStart < tiles.length && tiles[slotStart].start < start) {
    start = tiles[slotStart].start;
    end = tiles[slotStart].end;
    return { tiles, from: a.slice(start, end), to: b.slice(start, b.length - (a.length - end)), slotStart, slotEnd: slotStart + 1 };
  }
  return { tiles, from: '', to: b.slice(start, b.length - (a.length - start)), slotStart, slotEnd: slotStart };
}

/** Two distractor graphemes for the slot: same kind (vowel / consonant / digraph), never the answer or the old one. */
export function distractors(step, chainWords, random = Math.random) {
  const { from, to } = step;
  const lower = to.toLowerCase();
  const pool = lower.length === 1 && VOWEL_POOL.includes(lower) ? VOWEL_POOL
    : lower.length > 1 ? DIGRAPH_POOL : CONS_POOL;
  const words = new Set(chainWords.map((w) => w.toLowerCase()));
  const head = step.tiles.slice(0, step.slotStart).map((t) => t.text).join('').toLowerCase();
  const tail = step.tiles.slice(step.slotEnd).map((t) => t.text).join('').toLowerCase();
  const ok = (g) => g !== lower && g !== from.toLowerCase() && !RUDE.has(head + g + tail) && !words.has(head + g + tail);
  const cands = pool.filter(ok);
  const out = [];
  while (out.length < 2 && cands.length) out.push(cands.splice(Math.floor(random() * cands.length), 1)[0]);
  return out;
}

export default function Chain({ item, onResult, hint, onNext }) {
  const { isKnown } = usePlayer();
  const words = item.words ?? [];
  const [round, setRound] = useState(1); // building words[round] from words[round - 1]
  const cur = words[round - 1];
  const target = words[round];
  const gr = item.wordGraphemes ?? []; // the build's graphemes per word
  const step = useMemo(() => chainStep(cur, target, gr[round - 1]), [cur, target]);
  const options = useMemo(() => {
    const d = distractors(step, words);
    return arrange([step.to, ...d], 0);
  }, [step]);
  const f = useGame({
    // the bubble never prints the next word (she builds it from its sounds); the voice says it
    item, onResult, hint, onNext, prompt: 'Read it. Then change one tile!', totalWords: words.length,
    sayPrompt: () => sayAndWait(`Read it. Now make ${words[1]}!`),
  });
  const [litTiles, setLitTiles] = useState(null); // tile indices lit during the sound-out
  const [built, setBuilt] = useState(null); // the grapheme shown in the slot (the pick, before it is judged)

  // map a letter index of the target word to the tile it sits in on screen (slot tiles collapse to one slot)
  const tileOfTargetLetter = (i) => {
    const slotFrom = step.slotStart < step.tiles.length ? step.tiles[step.slotStart].start : cur.length;
    if (i < slotFrom) return step.tiles.findIndex((t) => i >= t.start && i < t.end);
    if (i < slotFrom + step.to.length) return 'slot';
    const j = i - step.to.length + step.from.length;
    return step.tiles.findIndex((t) => j >= t.start && j < t.end);
  };

  useHintSteps(f, {
    clear: () => { setLitTiles(null); },
    sound: (alive) => {
      const spans = spansOf(target, gr[round]);
      return soundOut(target, spans, {
        alive, onLight: (k) => setLitTiles(k === null ? null : new Set(spans[k].idx.map(tileOfTargetLetter))),
      });
    },
    model: async (alive) => {
      await sayAndWait(target, { rate: 0.8 });
      if (alive()) f.speak('Tap it!');
    },
  });

  async function choose(g, el) {
    if (f.locked) return;
    const correct = g === step.to;
    if (!correct && f.step >= 3) return;
    setBuilt(g);
    if (!correct) {
      await f.wrong(g);
      setBuilt(null);
      return;
    }
    const last = round === words.length - 1;
    await f.right(g, { el, word: target, final: last });
    if (!last) {
      setBuilt(null);
      setRound(round + 1);
      f.speak(`Now make ${words[round + 1]}!`, 'Change one tile!');
    }
  }

  const slotText = built ?? (step.from || '');
  const done = f.phase === 'celebrate' || f.phase === 'done';
  const shown = done ? tilesOf(target, gr[round]).map((t, i) => ({ ...t, i })) : null;
  return (
    <GameFrame f={f}>
      <div class="game-panel game-chain-panel">
        {round > 1 && (
          <div class="game-chain-ladder">
            {words.slice(0, done ? round + 1 : round).map((w, k) => (
              <ReadingText key={k} text={w} size="md" gold={[0]} onTap={(i) => f.tapWord(`${k}:${i}`)} isKnown={isKnown} />
            ))}
          </div>
        )}
        <div class="game-tiles" dir="ltr">
          {shown
            ? shown.map((t) => <span key={t.i} class="game-tile is-gold">{t.text}</span>)
            : step.tiles.map((t, i) => {
              const inSlot = i >= step.slotStart && i < step.slotEnd;
              if (inSlot && i > step.slotStart) return null;
              const lit = litTiles && (inSlot ? litTiles.has('slot') : litTiles.has(i));
              return inSlot ? (
                <span key={i} class={`game-tile game-slot ${built ? 'is-filled' : ''} ${f.wrongKey ? 'is-muddled' : ''} ${f.step >= 1 ? 'is-glow' : ''} ${lit ? 'is-lit' : ''}`}>{slotText}</span>
              ) : (
                <span key={i} class={`game-tile ${lit ? 'is-lit' : ''}`}>{t.text}</span>
              );
            })}
          {!shown && step.slotStart === step.slotEnd && step.slotStart === step.tiles.length && (
            <span class={`game-tile game-slot ${built ? 'is-filled' : ''}`}>{built ?? ''}</span>
          )}
        </div>
        {item.pictures?.[round] && <span class="game-emoji game-chain-pic" aria-hidden="true">{item.pictures[round]}</span>}
      </div>
      <div class={`game-choices game-graphemes game-n-${options.length}`}>
        {options.map((g) => (
          <ChoiceTileButton key={`${round}-${g}`} f={f} g={g} target={f.step >= 3 && g === step.to} onPick={choose} />
        ))}
      </div>
    </GameFrame>
  );
}

function ChoiceTileButton({ f, g, target, onPick }) {
  const state = f.wrongKey === g ? 'is-muddled' : f.rightKey === g ? 'is-right' : '';
  return (
    <button type="button" class={`game-choice game-grapheme ${state} ${target ? 'is-target' : ''}`} data-choice={g}
      aria-label={g} onClick={(e) => onPick(g, e.currentTarget)}>
      <span class="reading-text reading-xl" dir="ltr" lang="en">{g}</span>
    </button>
  );
}

