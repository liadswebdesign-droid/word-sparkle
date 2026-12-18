// Somebody speaks: their picture, a bubble with the line (narrated; tap it to hear it again), and a soft Next when it has
// been said. The world stays in sight below. onLine(i) tells the world which line is on (the way home, adventure/Home.jsx).
import { useEffect, useRef, useState } from 'preact/hooks';
import { hush, sayAndWait, unlockAudio } from '../lib/audio.js';
import { SpeakerIcon } from '../games/GameFrame.jsx';
import { SPEAKERS } from './art.js';

const QUIET_MS = 450; // a new line's Next does not take the second tap of the last one

export function TalkPanel({ lines, onLine, onDone }) {
  const [at, setAt] = useState(0);
  const [ready, setReady] = useState(false);
  const shown = useRef(0);
  const over = useRef(false);
  const run = useRef(0);
  const text = lines[at];

  const speak = async () => {
    const id = ++run.current;
    await sayAndWait(text.say);
    if (run.current === id) setReady(true);
  };
  useEffect(() => {
    shown.current = performance.now();
    setReady(false);
    onLine?.(at);
    speak();
    // a tablet without a voice: Next comes after the time it takes to say it
    const t = setTimeout(() => setReady(true), Math.min(7000, 1200 + text.say.length * 55));
    return () => { run.current++; clearTimeout(t); hush(); };
  }, [at]);

  const next = () => {
    if (over.current || performance.now() - shown.current < QUIET_MS) return;
    unlockAudio();
    if (at + 1 < lines.length) return setAt(at + 1);
    over.current = true;
    return onDone();
  };

  return (
    <div class="adv-talk">
      <img key={`${at}:${text.who}`} class={`adv-talker is-${text.who}`} src={(SPEAKERS[text.who] ?? SPEAKERS.unicorn)(text.who === 'wind' ? 'asleep' : undefined)} alt="" draggable={false} />
      <div class="adv-talk-side">
        <button type="button" class="quest-speech adv-bubble" aria-label="Hear it again" onClick={() => { unlockAudio(); speak(); }}>
          <span class="quest-speech-text">{text.say}</span>
          <span class="quest-speech-ear"><SpeakerIcon size={30} /></span>
        </button>
        <div class="adv-talk-next">
          {ready && (
            <button type="button" class="game-next" onClick={next} aria-label="Next">
              <span>Next</span>
              <svg width="40" height="40" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 7l9 9-9 9M8 16h13" /></svg>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
