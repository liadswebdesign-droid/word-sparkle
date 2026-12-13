// Pieces the mini-games share: the choice tile, the hint-step hook, read-along, and printed choice words.
import { useEffect, useRef } from 'preact/hooks';
import { sayAndWait } from '../lib/audio.js';
import { ReadingText } from '../components/reading/ReadingText.jsx';
import { spansOf } from '../components/reading/graphemes.js';
import { sayWord, soundOut } from '../components/reading/sounds.js';

/** A pick: the right one celebrates; a wrong one starts the gag + next hint; while modelling only the answer counts. */
export async function pick(f, key, correct, el, { word, praise, consequence, final = true, after } = {}) {
  if (f.locked) return;
  if (correct) {
    await f.right(key, { el, word, praise, final });
    return after?.();
  }
  if (f.step >= 3) return; // the companion is showing the answer: other tiles just wait
  return f.wrong(key, { consequence });
}

/** A big choice button (>= 96 px). States: muddled (the oops wobble), right, target (the modelled answer pulses). */
export function ChoiceTile({ f, k, correct, word, praise, consequence, target, final, after, class: cls = '', label, children }) {
  const state = f.wrongKey === k ? 'is-muddled' : f.rightKey === k ? 'is-right' : '';
  const dim = (f.phase === 'celebrate' || f.phase === 'done') && f.rightKey !== k ? 'is-dim' : '';
  return (
    <button
      type="button"
      class={`game-choice ${state} ${dim} ${target ? 'is-target' : ''} ${cls}`}
      data-choice={k}
      aria-label={label}
      onClick={(e) => pick(f, k, correct, e.currentTarget, { word, praise, consequence, final, after })}
    >
      {children}
    </button>
  );
}

/**
 * Runs the game's own hint visuals when a hint step starts: sound(alive) for step 2, model(alive) for step 3.
 * clear() resets the game's lit / gold state when a gag starts or a step changes (a cut-off sequence leaves it set).
 */
export function useHintSteps(f, handlers) {
  const h = useRef(handlers);
  h.current = handlers;
  const oops = f.phase === 'oops';
  useEffect(() => {
    if (oops) h.current.clear?.();
  }, [oops]);
  useEffect(() => {
    if (!f.hintTick) return;
    h.current.clear?.();
    if (f.step === 2 && h.current.sound) f.run(h.current.sound);
    if (f.step === 3 && h.current.model) f.run(h.current.model);
  }, [f.hintTick]);
}

/** The companion reads words one at a time while each glows gold (finger-point reading). */
export async function readAlong(words, setGold, alive, { nonsense = false } = {}) {
  for (let k = 0; k < words.length; k++) {
    if (!alive()) return false;
    setGold([k]);
    if (nonsense) await sayWord(words[k], spansOf(words[k]), { nonsense, alive });
    else await Promise.all([sayAndWait(words[k], { rate: 0.8 }), new Promise((r) => setTimeout(r, 380))]);
  }
  if (alive()) setGold([]);
  return alive();
}

/** Sound out each printed choice in turn (the strategy hint for pick-a-word games), lighting it as it goes. */
export async function soundOutEach(choices, setLit, alive) {
  for (let c = 0; c < choices.length; c++) {
    const words = String(choices[c]).split(/\s+/).filter(Boolean); // "big pig": word by word
    for (let w = 0; w < words.length; w++) {
      const ok = await soundOut(words[w], spansOf(words[w]), { alive, onLight: (k) => setLit(k === null ? null : { choice: c, word: w, span: k }) });
      if (!ok) return false;
    }
  }
  setLit(null);
  return true;
}

/** Letter positions where same-length choices differ (glowed in the "look again" hint); [] when lengths differ. */
export function diffLetters(choices) {
  const words = choices.map((c) => String(c).toLowerCase());
  if (words.some((w) => w.length !== words[0].length)) return [];
  const out = [];
  for (let i = 0; i < words[0].length; i++) if (words.some((w) => w[i] !== words[0][i])) out.push(i);
  return out;
}

/** A printed choice word or phrase (Andika, no tap help: the tile itself is the tap). */
export function ChoiceWord({ text, glowIdx, glowG, lit, size = 'xl' }) {
  const glow = [];
  if (glowIdx?.length) glow.push({ word: 0, idx: glowIdx });
  if (glowG) glow.push({ word: 'all', g: glowG });
  return <ReadingText text={text} still size={size} glow={glow} lit={lit} />;
}

/**
 * A row of printed word choices. lit: { choice, span } from soundOutEach; glowIdx: letter positions to glow in every
 * choice; consequenceFor(choice): the narrated literal consequence of a wrong pick (trap words).
 */
export function WordChoices({ f, choices, answer, lit, glowIdx, glowG, praise, consequenceFor, size = 'xl', tracking = false }) {
  return (
    <div class={`game-choices game-words game-n-${choices.length} ${tracking ? 'is-tracking' : ''}`}>
      {choices.map((c, i) => (
        <ChoiceTile
          key={c} f={f} k={c} word={c} correct={c === answer} praise={praise}
          consequence={consequenceFor?.(c)} target={f.step >= 3 && c === answer} label={c}
        >
          <ChoiceWord text={c} size={size} glowIdx={glowIdx} glowG={glowG} lit={lit && (lit.choice === i || lit.choice === 'all') ? { word: lit.word ?? 0, span: lit.span } : null} />
        </ChoiceTile>
      ))}
    </div>
  );
}
