// Somebody speaks: their picture, a bubble with the line (narrated; tap it to hear it again), and Next as soon as she has
// seen who it is: a girl who reads faster than the voice, or plays it again, does not have to sit it out. The world
// stays in sight below. onLine(i) tells the world which line is on (the way home, adventure/Home.jsx).
import { useEffect, useRef, useState } from 'preact/hooks';
import { hush, say, unlockAudio } from '../lib/audio.js';
import { SpeakerIcon } from '../games/GameFrame.jsx';
import { SPEAKERS } from './art.js';

const NEXT_MS = 700; // Next is gone this long at a new line, so it does not take the second tap of the last one

export function TalkPanel({ lines, onLine, onDone }) {
  const [at, setAt] = useState(0);
  const [ready, setReady] = useState(false);
  const over = useRef(false);
  const text = lines[at];

  useEffect(() => {
    setReady(false);
    onLine?.(at);
    say(text.say);
    const t = setTimeout(() => setReady(true), NEXT_MS);
    return () => { clearTimeout(t); hush(); };
  }, [at]);

  const next = () => {
    if (over.current || !ready) return;
    unlockAudio();
    if (at + 1 < lines.length) return setAt(at + 1);
    over.current = true;
    return onDone();
  };

  return (
    <div class="adv-talk">
      <img key={`${at}:${text.who}`} class={`adv-talker is-${text.who}`} src={(SPEAKERS[text.who] ?? SPEAKERS.unicorn)(text.who === 'wind' ? 'asleep' : undefined)} alt="" draggable={false} />
      <div class="adv-talk-side">
        <button type="button" class="quest-speech adv-bubble" aria-label="Hear it again" onClick={() => { unlockAudio(); say(text.say); }}>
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
