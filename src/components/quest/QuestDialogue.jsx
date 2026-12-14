// A dialogue step: a character speaks. The line is narrated and shown in a bubble; it is never "read this" (it is not
// tagged). A soft Next arrives when the line has been said (or at once on a tap of the bubble).
import { useEffect, useRef, useState } from 'preact/hooks';
import { usePlayer, SpeakerIcon } from '../../games/GameFrame.jsx';
import { AvatarImg } from '../AvatarImg.jsx';
import { sayAndWait, hush, unlockAudio } from '../../lib/audio.js';
import { CharArt } from './CharArt.jsx';

function avatarSize() {
  const h = typeof window !== 'undefined' ? window.innerHeight : 800;
  return Math.round(Math.max(220, Math.min(330, h * 0.4)));
}

export function QuestDialogue({ step, onNext }) {
  const { recipe } = usePlayer();
  const [ready, setReady] = useState(false);
  const live = useRef(true);
  const size = avatarSize();

  const speak = async () => {
    unlockAudio();
    await sayAndWait(step.say);
    if (live.current) setReady(true);
  };
  useEffect(() => {
    live.current = true;
    speak();
    // never wait on a voice that does not come (no speech on the device): Next shows after a short read time
    const t = setTimeout(() => live.current && setReady(true), Math.min(6000, 1200 + step.say.length * 45));
    return () => {
      live.current = false;
      clearTimeout(t);
      hush();
    };
  }, [step]);

  return (
    <div class={`quest-dialogue is-${step.speaker}`}>
      <div class="quest-dialogue-speaker">
        <CharArt id={step.speaker} height={Math.round(size * 1.05)} class="quest-talk" />
      </div>
      <div class="quest-dialogue-mid">
        <button type="button" class="quest-speech" onClick={speak} aria-label="Hear it again">
          <span class="quest-speech-text">{step.say}</span>
          <span class="quest-speech-ear"><SpeakerIcon size={30} /></span>
        </button>
        <div class="game-next-row">
          {ready && (
            <button type="button" class="game-next" onClick={onNext} aria-label="Next">
              <span>Next</span>
              <svg width="40" height="40" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="4"
                stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 7l9 9-9 9M8 16h13" /></svg>
            </button>
          )}
        </div>
      </div>
      <div class="game-avatar quest-dialogue-me" style={{ '--av-size': `${size}px` }}>
        {recipe && <AvatarImg recipe={recipe} expr="happy" size={size} title="you" />}
      </div>
    </div>
  );
}
