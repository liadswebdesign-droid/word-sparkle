// The unicorn companion's gentle heads-up, 5 minutes before the daily limit (engine/timer.js 'warn25'). It slides
// in at the bottom left, says its line out loud (she may not read "quest" yet), and slides away by itself. No clock,
// no countdown and nothing sad (PLAN constraint 7). Tap to send it away sooner.
import { useEffect, useState } from 'preact/hooks';
import { say } from '../lib/audio.js';

const BASE = import.meta.env.BASE_URL;
const LINE = 'One more quest, then we rest!';
const SHOW_MS = 7000;

export function CompanionNote({ onDone }) {
  const [leaving, setLeaving] = useState(false);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    say(LINE);
    const a = setTimeout(() => setLeaving(true), SHOW_MS);
    return () => clearTimeout(a);
  }, []);
  if (gone) return null;
  return (
    <button
      type="button"
      class={`companion-note ${leaving ? 'is-leaving' : ''}`}
      onClick={() => setLeaving(true)}
      onAnimationEnd={(e) => e.animationName === 'note-out' && (setGone(true), onDone?.())}
    >
      <img src={`${BASE}art/char-unicorn.webp`} alt="" width="160" height="215" draggable={false} />
      <span class="companion-bubble reading">{LINE}</span>
    </button>
  );
}
