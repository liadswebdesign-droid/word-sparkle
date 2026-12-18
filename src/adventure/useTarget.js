// The state useTyping() and TypeSlots need of a game (games/GameFrame.jsx useGame), for a word she types in the adventure:
// the same three hint steps, but the world around her does the reacting, so there is no gag, no praise and no Next here.
//
//   const f = useTarget({ first, onStep, onRight, speak });
//   first    the hint step it starts with (2: she picked a picture, so the word is sounded out at once)
import { useEffect, useRef, useState } from 'preact/hooks';
import { STEPS } from '../games/ladder.js';
import { play } from '../lib/sfx.js';

export const LOOK_AGAIN = "Hmm, let's look again."; // the words of every typed game (GameFrame.jsx), already recorded
const WOBBLE_MS = 420;

export function useTarget({ first = 0, onStep, onRight, speak }) {
  const [phase, setPhaseState] = useState('play'); // play | oops | done
  const phaseRef = useRef('play');
  const setPhase = (p) => { phaseRef.current = p; setPhaseState(p); };
  const [step, setStep] = useState(first);
  const [hintTick, setHintTick] = useState(0);
  const stepRef = useRef(first);
  const runId = useRef(0);
  const live = useRef(true);
  const timer = useRef(0);

  const go = (n) => {
    stepRef.current = n;
    setStep(n);
    setHintTick((t) => t + 1);
    onStep?.(n);
    if (n === STEPS.LOOK) speak(LOOK_AGAIN);
  };
  useEffect(() => {
    live.current = true;
    if (first) timer.current = setTimeout(() => go(first), 250);
    return () => { live.current = false; runId.current++; clearTimeout(timer.current); };
  }, []);

  return {
    phase, step, hintTick, locked: phase !== 'play', speak,
    run(fn) {
      const id = ++runId.current;
      return fn(() => live.current && runId.current === id);
    },
    async wrong() {
      if (phaseRef.current !== 'play') return;
      runId.current++;
      setPhase('oops');
      play('oops');
      await new Promise((r) => setTimeout(r, WOBBLE_MS));
      if (!live.current) return;
      setPhase('play');
      go(Math.min(STEPS.MODEL, stepRef.current + 1));
    },
    right() {
      if (phaseRef.current !== 'play') return;
      runId.current++;
      setPhase('done');
      onRight();
    },
    /** The help button: she has the letters that were right already, so it goes on with the sounds, then the model. */
    help() {
      if (phaseRef.current === 'play') go(Math.min(STEPS.MODEL, Math.max(STEPS.SOUND, stepRef.current + 1)));
    },
  };
}
