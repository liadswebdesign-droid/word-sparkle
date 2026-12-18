// The shared wrapper every mini-game plays inside (BP-D mistake and hint flow, STYLE.md 7.4).
//
//   const f = useGame({ item, onResult, hint, onNext, prompt, totalWords });
//   return <GameFrame f={f}>...the game's panel and choices...</GameFrame>;
//
// The game calls f.wrong(key) / f.right(key, { el }) and reads f.step (0 none, 1 look again, 2 sound it out,
// 3 the companion models it) and f.hintTick (bumps each time a step starts) to show its own hint visuals.
//   wrong -> the world reacts: one oops gag, identical every time and 1.2 s long (companion goggles, the picked thing
//            wobbles, the avatar's oops face, the same soft sound; sea + a bird she is looking for, see OopsSea). For trap words the literal consequence is narrated.
//            Then the next hint step. No red, no cross, no buzzer, no lost lives, nothing timed for the child.
//   right -> a bigger, varied celebration (6 kinds, never the same twice in a row), specific spoken praise after a
//            struggle, a short confirm when it was easy; onResult fires once; a soft Next arrives on its own.
import { createContext } from 'preact';
import { useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { AvatarImg } from '../components/AvatarImg.jsx';
import { Twinkle } from '../components/Icon.jsx';
import { say, sayAndWait, hush, unlockAudio, preloadItem, preloadVoice } from '../lib/audio.js';
import { play } from '../lib/sfx.js';
import { CELEBRATIONS, CELEBRATION_SOUND, pickCelebration } from './celebrations.js';
import { createLadder, ladderWrong, ladderNextRound, ladderResult, STEPS } from './ladder.js';
import '../styles/games.css';

const BASE = import.meta.env.BASE_URL;

/** Who is playing: her avatar recipe, words she has mastered, and the real-word list (scramble blocklist). */
export const PlayerContext = createContext({ recipe: null, isKnown: () => false, isReal: () => false });
export const usePlayer = () => useContext(PlayerContext);

export const OOPS_MS = 1200; // STYLE.md 7.4 (hard cap 1500)
export const CELEBRATE_MS = 1400; // STYLE.md 7.1 --dur-celebrate
const ROUND_MS = 700; // a Chain swap that is right: a small gold moment, then the next swap
export { CELEBRATIONS, pickCelebration };

const CONFIRM = ['Yes!', 'You got it!', "That's it!", 'Yes, you read it!'];
const PRAISE = {
  [STEPS.LOOK]: 'You looked again and found it!',
  [STEPS.SOUND]: 'You sounded out every letter!',
  [STEPS.MODEL]: 'We read it together!',
};
const LOOK_AGAIN = "Hmm, let's look again.";

// Same shape as learner.hintLadder (src/engine/learner.js) for pages without a learner (dev page).
const fallbackHint = (item, attempt) =>
  attempt === 1 ? { step: 1, action: 'look-again', say: LOOK_AGAIN, glow: item?.tricky ?? null, consequence: item?.kind === 'meaning' }
    : attempt === 2 ? { step: 2, action: 'sound-out', graphemes: item?.graphemes ?? null, say: null }
      : { step: 3, action: 'model', say: null, childRepeats: true, requeue: true };

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * @param {object} o
 * @param {object} o.item
 * @param {(result) => void} o.onResult called once: { correct, firstTry, hintsUsed, tappedWords, totalWords, typed? }
 * @param {(item, attempt) => object} [o.hint] learner.hintLadder
 * @param {() => void} [o.onNext] the soft Next button
 * @param {string} [o.prompt] the narrated instruction, said at the start and from the speaker button
 * @param {(alive) => Promise} [o.sayPrompt] says the prompt instead of say(prompt) (e.g. a nonsense word by sounds)
 * @param {number} [o.totalWords] words she is asked to read (for the tapped-words ratio)
 * @param {boolean} [o.typed] she types the answer (components/typing/)
 */
export function useGame({ item, onResult, hint, onNext, prompt, sayPrompt, totalWords = 0, typed = false }) {
  const [ladder, setLadder] = useState(createLadder);
  const [phase, setPhaseState] = useState('play'); // play | oops | round | celebrate | done
  const phaseRef = useRef('play'); // read by the handlers, so two quick taps never both count
  const setPhase = (p) => {
    phaseRef.current = p;
    setPhaseState(p);
  };
  const [step, setStep] = useState(0); // the hint step on show (changes after the gag)
  const [hintTick, setHintTick] = useState(0);
  const [line, setLine] = useState(prompt || '');
  const [wrongKey, setWrongKey] = useState(null);
  const [rightKey, setRightKey] = useState(null);
  const [show, setShow] = useState(null); // { kind, x, y, word }
  const root = useRef(null);
  const tapped = useRef(new Set());
  const reported = useRef(false);
  const runId = useRef(0);
  const live = useRef(true);
  const ladderRef = useRef(ladder);
  ladderRef.current = ladder;

  useEffect(() => {
    live.current = true;
    if (sayPrompt) run(sayPrompt);
    else if (prompt) say(prompt);
    // fetch this item's words, sounds and the praise lines now, so a hint or a right pick speaks at once
    preloadItem(item, prompt);
    preloadVoice([...CONFIRM, ...Object.values(PRAISE), LOOK_AGAIN]);
    return () => {
      live.current = false;
      runId.current++;
      hush();
    };
  }, []);

  /** Runs an async hint sequence; a newer run (or unmount) makes alive() false so the old one stops. */
  function run(fn) {
    const id = ++runId.current;
    return fn(() => live.current && runId.current === id);
  }

  /** Say a line; the bubble shows `shown` (pass a different text when the spoken line holds an answer). */
  function speak(text, shown = text) {
    setLine(shown);
    say(text);
  }

  async function speakAndWait(text, shown = text) {
    setLine(shown);
    await sayAndWait(text);
  }

  const hintFor = (attempt) => (hint ? hint(item, attempt) : fallbackHint(item, attempt)) ?? fallbackHint(item, attempt);

  /** shown: what the bubble says instead of the consequence (its spoken line may hold the answer she is typing). */
  async function wrong(key, { consequence, shown } = {}) {
    if (phaseRef.current !== 'play') return;
    unlockAudio();
    runId.current++; // stop any hint sequence in progress
    const next = ladderWrong(ladderRef.current);
    setLadder(next);
    setWrongKey(key);
    setPhase('oops');
    play('oops'); // the same gentle bloop, together with the gag
    const said = consequence ? speakAndWait(consequence, shown) : (hush(), Promise.resolve());
    await Promise.all([pause(OOPS_MS), said]);
    if (!live.current) return;
    setWrongKey(null);
    setPhase('play');
    setStep(next.step);
    setHintTick((t) => t + 1);
    const h = hintFor(next.step);
    if (next.step === STEPS.LOOK) speak(h.say || LOOK_AGAIN);
    else if (next.step === STEPS.SOUND) setLine("Let's sound it out.");
    else if (next.step === STEPS.MODEL) setLine("Let's read it together.");
  }

  /**
   * A right pick. el: the element to celebrate from. final: false for a Chain swap that is not the last.
   * praise: extra narrated line after the praise (a riddle's or silly sentence's explanation).
   */
  async function right(key, { el, word, final = true, praise } = {}) {
    if (phaseRef.current !== 'play') return;
    unlockAudio();
    runId.current++;
    hush();
    setRightKey(key);
    const at = pointOf(el, root.current);
    const s = ladderRef.current;
    if (!final) {
      setPhase('round');
      setShow({ kind: 'burst', ...at, word, small: true });
      play('pop');
      await pause(ROUND_MS);
      if (!live.current) return;
      setShow(null);
      setRightKey(null);
      setLadder(ladderNextRound(s));
      setStep(0);
      setPhase('play');
      return;
    }
    if (!reported.current) {
      reported.current = true;
      onResult?.(ladderResult(s, { tappedWords: tapped.current.size, totalWords, typed }));
    }
    setPhase('celebrate');
    const kind = pickCelebration();
    setShow({ kind, ...at, word });
    play(CELEBRATION_SOUND[kind]); // the sound that matches this celebration
    const text = s.wrongs === 0 ? CONFIRM[Math.floor(Math.random() * CONFIRM.length)] : PRAISE[s.worst] || CONFIRM[0];
    const spoken = (async () => {
      await speakAndWait(text);
      if (praise && live.current) await speakAndWait(praise);
    })();
    await pause(CELEBRATE_MS);
    if (!live.current) return;
    setPhase('done');
    await spoken;
  }

  /** A tap on a reading word (counts distinct words; key it per text part when a game shows several). */
  const tapWord = (key) => tapped.current.add(String(key));

  return {
    item, phase, step, hintTick, line, wrongKey, rightKey, show, root,
    locked: phase !== 'play',
    modeled: ladder.modeled,
    wrongs: ladder.wrongs,
    glowG: step >= STEPS.LOOK ? hintFor(1).glow : null,
    prompt,
    run, speak, speakAndWait, wrong, right, tapWord,
    repeatPrompt: () => (sayPrompt ? (setLine(prompt), run(sayPrompt)) : prompt && speak(prompt)),
    next: () => onNext?.(),
  };
}

function pointOf(el, root) {
  if (!el || !root) return { x: null, y: null };
  const a = el.getBoundingClientRect();
  const b = root.getBoundingClientRect();
  return { x: a.left - b.left + a.width / 2, y: a.top - b.top + a.height / 2 };
}

function avatarSize() {
  const h = typeof window !== 'undefined' ? window.innerHeight : 800;
  return Math.round(Math.max(220, Math.min(330, h * 0.4)));
}

/**
 * Layout + reactions. Children are the game's own panel and choices. room: a quest room step, where the room is the
 * whole screen behind the frame (styles/quest.css .game-frame.is-room): the companion and the avatar stand in front.
 * keys: the letter keyboard of a typed item, a row of its own under everything (styles/typing.css); Next takes its place.
 */
export function GameFrame({ f, children, room = false, keys = null }) {
  const { recipe } = usePlayer();
  const size = useMemo(avatarSize, []);
  const expr = f.phase === 'oops' ? 'oops' : f.phase === 'celebrate' || f.phase === 'done' ? 'giggle' : 'happy';
  const showKind = f.show?.kind;
  const next = (
    <div class="game-next-row">
      {f.phase === 'done' && (
        <button type="button" class="game-next" onClick={f.next} aria-label="Next">
          <span>Next</span>
          <svg width="40" height="40" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="4"
            stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 7l9 9-9 9M8 16h13" /></svg>
        </button>
      )}
    </div>
  );
  return (
    <div
      ref={f.root}
      class={`game-frame is-${f.phase} ${room ? 'is-room' : ''} ${keys ? 'is-typing' : ''} ${showKind && !f.show.small ? `game-celebrate-${showKind}` : ''}`}
      data-step={f.step}
      onPointerDown={() => unlockAudio()}
    >
      <div class="game-companion">
        {f.line && <p class="game-bubble">{f.line}</p>}
        <div class="game-unicorn">
          <img src={`${BASE}art/char-unicorn.webp`} alt="" width="190" height="255" draggable={false} />
          {f.phase === 'oops' && <Goggles />}
          {f.phase === 'oops' && <OopsSea />}
        </div>
        {f.prompt && (
          <button type="button" class="round-btn game-hear" aria-label="Hear it again" onClick={f.repeatPrompt}>
            <SpeakerIcon />
          </button>
        )}
      </div>

      <div class="game-stage">
        {children}
        {!keys && next}
      </div>

      <div class="game-avatar" style={{ '--av-size': `${size}px` }}>
        {recipe && <AvatarImg recipe={recipe} expr={expr} size={size} title="you" />}
      </div>

      {keys && <div class="typing-dock">{keys}{next}</div>}

      {f.show && <Celebration show={f.show} />}
    </div>
  );
}

function Celebration({ show }) {
  const { kind, x, y, word, small } = show;
  const at = x === null ? { left: '50%', top: '40%' } : { left: `${x}px`, top: `${y}px` };
  if (kind === 'dash') {
    return (
      <div class="game-cel-dash" aria-hidden="true">
        <span class="game-cel-rainbow" />
        <img src={`${BASE}art/char-unicorn.webp`} alt="" width="120" height="161" />
      </div>
    );
  }
  if (kind === 'confetti' && word) {
    return (
      <div class="game-cel-confetti" style={at} aria-hidden="true">
        {[...word].map((ch, i) => (
          <span key={i} class="game-cel-letter" style={{ '--i': i, '--n': word.length }}>
            <b>{ch}</b>
            <Twinkle size={30} />
          </span>
        ))}
      </div>
    );
  }
  // burst (also the small round burst); wave / hop / pop are CSS on the frame plus a few twinkles here
  const n = small ? 7 : kind === 'burst' ? 12 : 5;
  return (
    <div class={`game-cel-burst ${small ? 'is-small' : ''}`} style={at} aria-hidden="true">
      {Array.from({ length: n }, (_, i) => {
        const a = (360 / n) * i + (i % 2) * 17;
        const d = (small ? 50 : 70) + ((i * 37) % 70);
        return (
          <span key={i} class={`game-cel-twinkle ${i % 3 === 2 ? 'is-white' : ''}`} style={{ '--a': `${a}deg`, '--d': `${d}px`, '--i': i }}>
            <Twinkle size={small ? 24 : 34} />
          </span>
        );
      })}
    </div>
  );
}

// Swim goggles slipped onto the companion for the oops gag (drawn in plum line, STYLE.md 7.4).
function Goggles() {
  return (
    <svg class="game-goggles" viewBox="0 0 120 50" aria-hidden="true">
      <path d="M8 24 Q4 10 18 8" fill="none" stroke="var(--c-line)" stroke-width="5" stroke-linecap="round" />
      <path d="M112 24 Q116 10 102 8" fill="none" stroke="var(--c-line)" stroke-width="5" stroke-linecap="round" />
      <circle cx="38" cy="26" r="19" fill="var(--c-sky-100)" stroke="var(--c-line)" stroke-width="5" />
      <circle cx="82" cy="26" r="19" fill="var(--c-sky-100)" stroke="var(--c-line)" stroke-width="5" />
      <path d="M57 24 h6" stroke="var(--c-line)" stroke-width="5" stroke-linecap="round" />
      <circle cx="31" cy="19" r="5" fill="#fff" />
      <circle cx="75" cy="19" r="5" fill="#fff" />
    </svg>
  );
}

// The oops gag's second half: the companion in goggles peers at a little sea, and a bird bobs up in it. Pure CSS, no
// randomness: it is the same 1.2 s every time (STYLE.md 7.4).
function OopsSea() {
  return (
    <svg class="oops-sea" viewBox="0 0 190 60" aria-hidden="true">
      <g class="oops-bird">
        <ellipse cx="146" cy="24" rx="13" ry="10" fill="var(--c-cloud)" stroke="var(--c-line)" stroke-width="3.5" />
        <path d="M158 22 l11 4 -11 4z" fill="var(--c-lemon-100)" stroke="var(--c-line)" stroke-width="3" stroke-linejoin="round" />
        <circle cx="151" cy="20" r="2.4" fill="var(--c-line)" />
      </g>
      <path d="M0 34 q12 -12 24 0 t24 0 t24 0 t24 0 t24 0 t24 0 t24 0 t24 0 V60 H0z" fill="var(--c-sky-300)" stroke="var(--c-line)" stroke-width="3.5" stroke-linejoin="round" />
    </svg>
  );
}

export function SpeakerIcon({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="4"
      stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M5 12v8h5l7 6V6l-7 6z" />
      <path d="M22 11c2 3 2 7 0 10M26 7c4 5 4 13 0 18" />
    </svg>
  );
}
