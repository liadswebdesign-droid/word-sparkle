// <GiftReveal gift={{ kind, id }} onDone={fn} />: a surprise gift box (PLAN T4.2). A full-screen, calm overlay: a
// wobbling gift box she taps to open; the lid pops, twinkles burst and the new piece shows, named out loud. A big tick
// closes it (onDone). No words to read, no timer, nothing to fail. The gift is already hers when this shows
// (rewards.onQuestDone grants it), so leaving never loses it. Reusable: the quest screen shows it after a first finish.
// T5.2: a gift from her sister is a wrapped box in her room (GiftBox, drawn by components/room/Stage.jsx); she already
// tapped that box, so `startOpen` opens it at once.
import { useEffect, useRef, useState } from 'preact/hooks';
import { artOf } from '../../lib/room.js';
import { wearArt } from '../../lib/shop.js';
import { say } from '../../lib/audio.js';
import { play } from '../../lib/sfx.js';
import { Icon, Twinkle } from '../Icon.jsx';
import '../../styles/rewards.css';

const BASE = import.meta.env.BASE_URL;

export function GiftBox() {
  // A plump pastel box with a ribbon: lid and body drawn apart so the lid can pop off. Plum line, gold bow = reading magic.
  return (
    <svg class="gift-box" viewBox="0 0 220 220" width="100%" height="100%" aria-hidden="true">
      <g class="gift-body">
        <rect x="34" y="100" width="152" height="104" rx="22" fill="var(--c-petal-200)" stroke="var(--c-line)" stroke-width="6" />
        <rect x="96" y="100" width="28" height="104" fill="var(--c-lilac-300)" stroke="var(--c-line)" stroke-width="6" />
      </g>
      <g class="gift-lid">
        <rect x="24" y="70" width="172" height="44" rx="20" fill="var(--c-petal-100)" stroke="var(--c-line)" stroke-width="6" />
        <rect x="96" y="70" width="28" height="44" fill="var(--c-lilac-200)" stroke="var(--c-line)" stroke-width="6" />
        <path d="M110 68c-10-26-42-24-38-6 3 12 24 10 38 6zM110 68c10-26 42-24 38-6-3 12-24 10-38 6z" fill="var(--c-gold)" stroke="var(--c-line)" stroke-width="6" stroke-linejoin="round" />
        <circle cx="110" cy="66" r="9" fill="var(--c-gold-glow)" stroke="var(--c-line)" stroke-width="5" />
      </g>
    </svg>
  );
}

export function GiftReveal({ gift, onDone, startOpen = false }) {
  const [open, setOpen] = useState(false);
  const art = gift?.kind === 'wear' ? wearArt(gift.id) : artOf(gift);
  const btn = useRef(null);
  const openIt = () => {
    if (open || !art) return;
    setOpen(true);
    play('gift');
    setTimeout(() => say(art.label), 500);
  };
  useEffect(() => {
    btn.current?.focus?.();
    if (startOpen) openIt();
  }, []);
  if (!art) return null;

  return (
    <div class="gift-overlay" role="dialog" aria-label="A surprise gift">
      <div class="gift-stage">
        <div class={`gift-burst ${open ? 'is-open' : ''}`} aria-hidden="true">
          {[0, 1, 2, 3, 4, 5].map((i) => <Twinkle key={i} size={i % 2 ? 30 : 42} class={`gift-twinkle gt${i}`} />)}
        </div>
        <button type="button" ref={btn} class={`gift-tap ${open ? 'is-open' : ''}`} aria-label={open ? art.label : 'Open the gift'} onClick={openIt} disabled={open}>
          <GiftBox />
        </button>
        {open && (
          <div class={`gift-prize ${art.room ? 'is-room' : ''} ${art.wear ? 'is-wear' : ''}`}>
            <img src={`${BASE}${art.src}`} alt={art.label} draggable={false} style={art.filter ? { filter: art.filter } : undefined} />
          </div>
        )}
      </div>
      {open && (
        <button type="button" class="gift-done" aria-label="Done" onClick={() => onDone?.()}>
          <Icon name="check" size={48} />
        </button>
      )}
    </div>
  );
}
