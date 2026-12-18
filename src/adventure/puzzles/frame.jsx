// What the three puzzles share: the flow (a try, the soft "not yet", three hint steps, the party) and the frame around
// them (the companion and what she says on top; the puzzle fills the rest of the box it is given).
//
//   const p = usePuzzle({ data, onResult, onNext, typed, totalWords, onHint, tip });   tip: how it works, said once
//   p.miss(react)    a wrong try: react() shows and says what happened, then the next hint step begins
//   p.win(el)        solved: the party, onResult once, then Next
//   p.phase          play | busy (the world reacts) | done
//   p.step           0 none | 1 which one to look at | 2 one step together | 3 shown, and she finishes it
// The hint steps and the result are the ones of every game (games/ladder.js). The help button gives the next step too: it
// counts like a try, because the learner must know that she had help. Nothing here waits for her, and nothing hurries her.
import { useEffect, useRef, useState } from 'preact/hooks';
import { say, sayAndWait, hush, unlockAudio } from '../../lib/audio.js';
import { play } from '../../lib/sfx.js';
import { createLadder, ladderWrong, ladderResult } from '../../games/ladder.js';
import { SpeakerIcon } from '../../games/GameFrame.jsx';
import { ReadingText } from '../../components/reading/ReadingText.jsx';
import { Twinkle } from '../../components/Icon.jsx';
import '../../styles/games.css';
import '../../styles/adventure-puzzles.css';

const BASE = import.meta.env.BASE_URL;
const PRAISE = ['Yes! You worked it out!', 'Wow, what a thinker!', 'You cracked it!', "That's it! So clever!"];
const PRAISE_HELPED = ['You kept thinking, and you got it!', 'We cracked it together!'];
const NEXT_MS = 900; // Next comes after the first sparkle, so a second tap of her last move never lands on it
const any = (list) => list[Math.floor(Math.random() * list.length)];

export function usePuzzle({ data, onResult, onNext, typed = false, totalWords = 0, onHint, tip }) {
  const ladder = useRef(createLadder());
  const [phase, setPhaseState] = useState('play');
  const phaseRef = useRef('play'); // read by the handlers, so two quick taps never both count
  const setPhase = (x) => { phaseRef.current = x; setPhaseState(x); };
  const [step, setStep] = useState(0);
  const [line, setLine] = useState(data.say);
  const [next, setNext] = useState(false);
  const live = useRef(true);
  const reported = useRef(false);
  const tapped = useRef(new Set());
  const touched = useRef(false); // she is at work already: the tip on how it works keeps quiet
  const hintRef = useRef(onHint);
  hintRef.current = onHint;

  useEffect(() => {
    live.current = true;
    sayAndWait(data.say).then(() => { if (tip && live.current && !touched.current) speak(tip); });
    return () => { live.current = false; hush(); };
  }, []);

  const speak = (text) => { touched.current = true; setLine(text); say(text); };
  const speakAndWait = (text) => { touched.current = true; setLine(text); return sayAndWait(text); };

  function nextHint() {
    ladder.current = ladderWrong(ladder.current);
    setStep(ladder.current.step);
    hintRef.current?.(ladder.current.step);
  }
  async function miss(react) {
    if (phaseRef.current !== 'play') return;
    unlockAudio();
    setPhase('busy');
    await react();
    if (!live.current) return;
    setPhase('play');
    nextHint();
  }
  function help() {
    if (phaseRef.current !== 'play') return;
    unlockAudio();
    play('pop');
    nextHint();
  }
  function win() {
    if (phaseRef.current === 'done') return;
    setPhase('done');
    if (!reported.current) {
      reported.current = true;
      onResult?.(ladderResult(ladder.current, { tappedWords: tapped.current.size, totalWords, typed }));
    }
    play('burst');
    speak(any(ladder.current.wrongs ? PRAISE_HELPED : PRAISE));
    setTimeout(() => live.current && setNext(true), NEXT_MS);
  }
  return {
    touch: () => { touched.current = true; },
    phase, step, line, next, live, locked: phase !== 'play', miss, win, help, speak, speakAndWait,
    busy: (on) => setPhase(on ? 'busy' : 'play'),
    isLocked: () => phaseRef.current !== 'play',
    tapWord: (key) => { touched.current = true; tapped.current.add(String(key)); },
    again: () => { setLine(data.say); say(data.say); },
    onNext: () => onNext?.(),
  };
}

/** The box: the companion's row, then the puzzle. kind colors it (advp-clues, advp-code, advp-route). */
export function PuzzleFrame({ p, kind, children }) {
  return (
    <div class={`advp advp-${kind} is-${p.phase}`} data-step={p.step} onPointerDown={() => unlockAudio()}>
      <div class="advp-top">
        <img class="advp-unicorn" src={`${BASE}art/char-unicorn.webp`} alt="" width="66" height="88" draggable={false} />
        <p class="advp-bubble">{p.line}</p>
        <button type="button" class="advp-round" aria-label="Hear it again" onClick={p.again}><SpeakerIcon /></button>
        <button type="button" class="advp-round advp-help" aria-label="Help me" disabled={p.locked} onClick={p.help}>
          <svg width="36" height="36" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M16 3.5a8.5 8.5 0 0 0-5 15.4c1 .8 1.5 1.8 1.5 3v.6h7v-.6c0-1.2.5-2.2 1.5-3a8.5 8.5 0 0 0-5-15.4zM13 27h6" />
          </svg>
        </button>
      </div>
      {children}
      {p.phase === 'done' && <Sparkles />}
      {p.next && (
        <div class="advp-next">
          <button type="button" class="game-next" onClick={p.onNext} aria-label="Next">
            <span>Next</span>
            <svg width="40" height="40" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 7l9 9-9 9M8 16h13" /></svg>
          </button>
        </div>
      )}
    </div>
  );
}

function Sparkles() {
  return (
    <div class="advp-sparkles" aria-hidden="true">
      {Array.from({ length: 16 }, (_, i) => <span key={i} style={{ '--x': `${(i * 61) % 100}%`, '--y': `${(i * 37) % 90}%`, '--i': i }}><Twinkle size={26 + (i % 3) * 12} /></span>)}
    </div>
  );
}

/** A list of things to read (clues, rules). glow: the row a hint points at; done: rows she has kept. */
export function ReadList({ p, rows, glow = -1, class: cls = '' }) {
  return (
    <ol class={`advp-list ${cls}`} role="list">
      {rows.map((r, i) => (
        <li key={i} class={`advp-row ${glow === i ? 'is-glow' : ''}`} data-row={i}>
          <span class="advp-dot" aria-hidden="true" />
          <ReadingText text={r.text} words={r.words} size="md" onTap={(w) => p.tapWord(`${i}:${w}`)} />
        </li>
      ))}
    </ol>
  );
}

export const countWords = (rows) => rows.reduce((n, r) => n + r.text.split(/\s+/).length, 0);
export const pause = (ms) => new Promise((r) => setTimeout(r, ms));
