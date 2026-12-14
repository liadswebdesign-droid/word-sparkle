// "Words I can read" (PLAN T4.2, BP-E): her garden. Every word she has mastered grows a flower with the word on it;
// tap a flower and the word is said. Under the flowers, a calendar strip of the days she played: it only ever ADDS a
// star. No streak, no count, no broken chain and no empty "missed" slots: a day she did not play is simply not there.
// Her stage and accuracy are never shown, and nothing here is ever taken away.
import { Fragment } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import content from '../gen/content.json';
import { useNav } from '../lib/nav.js';
import { profileStore } from '../lib/store.js';
import { masteredWords, playedDays } from '../lib/rewards.js';
import { say } from '../lib/audio.js';
import { RoundButton } from '../components/RoundButton.jsx';
import { Twinkle } from '../components/Icon.jsx';
import { RewardIcon } from '../components/rewards/RewardIcons.jsx';
import '../styles/garden.css';

export const meta = { id: 'garden', needsProfile: true, safeForUpdate: true };

const PETALS = ['var(--c-petal-200)', 'var(--c-lilac-300)', 'var(--c-mint-300)', 'var(--c-sky-300)', 'var(--c-peach-100)', 'var(--c-lemon-100)'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fontFor = (n) => (n <= 3 ? 30 : n <= 5 ? 26 : n <= 7 ? 21 : 17);

function Flower({ word, i, wiggle, onTap }) {
  const petal = PETALS[i % PETALS.length];
  return (
    <button type="button" class={`garden-flower ${wiggle ? 'is-wiggling' : ''}`} aria-label={word} onClick={onTap}
      style={{ '--grow-delay': `${Math.min(i, 14) * 70}ms`, '--tilt': `${((i * 37) % 9) - 4}deg` }}>
      <svg viewBox="0 0 140 176" width="100%" height="100%" aria-hidden="true">
        <path d="M70 108v64" stroke="var(--c-leaf)" stroke-width="7" stroke-linecap="round" fill="none" />
        <path d="M70 148c-18 0-30-10-32-24 16-2 30 6 32 24zM70 158c16 0 28-9 30-22-15-2-28 6-30 22z" fill="var(--c-mint-300)" stroke="var(--c-line)" stroke-width="3.5" stroke-linejoin="round" />
        {[0, 1, 2, 3, 4, 5, 6].map((k) => (
          <ellipse key={k} cx="70" cy="22" rx="20" ry="26" transform={`rotate(${k * (360 / 7)} 70 62)`} fill={petal} stroke="var(--c-line)" stroke-width="3.5" />
        ))}
        <circle cx="70" cy="62" r="38" fill="var(--c-gold-glow)" stroke="var(--c-line)" stroke-width="4" />
        <text x="70" y="62" text-anchor="middle" dominant-baseline="central" font-family="Andika, system-ui, sans-serif" font-weight="700"
          font-size={fontFor(word.length)} fill="var(--c-ink)">{word}</text>
      </svg>
    </button>
  );
}

const parts = (date) => ({ y: Number(date.slice(0, 4)), m: Number(date.slice(5, 7)) - 1, d: Number(date.slice(8, 10)) });

/** One twinkle per day she played, grouped under the month name. Nothing for the days she did not. */
function DayStrip({ days }) {
  const end = useRef(null);
  useEffect(() => { end.current?.scrollIntoView?.({ inline: 'end', block: 'nearest' }); }, [days.length]);
  let last = '';
  return (
    <ul class="garden-days" role="list" aria-label="Days I played">
      {days.map((date) => {
        const { y, m, d } = parts(date);
        const key = `${y}-${m}`;
        const head = key !== last;
        last = key;
        return (
          <Fragment key={date}>
            {head && <li key={`m${key}`} class="garden-month" aria-hidden="true">{MONTHS[m]}</li>}
            <li key={date} class="garden-day" aria-label={`${MONTHS[m]} ${d}`}>
              <b>{d}</b>
              <Twinkle size={22} />
            </li>
          </Fragment>
        );
      })}
      <li ref={end} class="garden-day-end" aria-hidden="true" />
    </ul>
  );
}

export default function Garden() {
  const nav = useNav();
  const id = nav.profileId;
  const store = useMemo(() => profileStore(id), [id]);
  const words = useMemo(() => masteredWords(store, content.items), [store]);
  const days = useMemo(() => playedDays(store), [store]);
  const [wiggle, setWiggle] = useState(null);
  const leave = () => (nav.depth > 1 ? nav.back() : nav.reset('hub'));

  const tap = (w) => {
    say(w.word);
    setWiggle(w.word);
    setTimeout(() => setWiggle((c) => (c === w.word ? null : c)), 700);
  };

  useEffect(() => { if (!words.length) say('Words you learn will grow flowers here!'); }, []);

  return (
    <main class="screen-fill garden-screen" aria-label="Words I can read">
      <RoundButton class="corner-tl" icon="back" label="Back" onClick={leave} />
      <span class="garden-badge" aria-hidden="true"><RewardIcon name="flower" size={44} /></span>
      <section class="garden-field">
        {words.length === 0 ? (
          <div class="garden-empty" aria-hidden="true">
            <svg viewBox="0 0 120 120" width="160" height="160">
              <ellipse cx="60" cy="100" rx="40" ry="10" fill="var(--c-peach-100)" stroke="var(--c-line)" stroke-width="3.5" />
              <path d="M60 96V62" stroke="var(--c-leaf)" stroke-width="6" stroke-linecap="round" fill="none" />
              <path d="M60 70c-14 0-22-8-24-18 12-1 22 5 24 18zM60 62c12 0 20-7 22-16-11-1-20 4-22 16z" fill="var(--c-mint-300)" stroke="var(--c-line)" stroke-width="3.5" stroke-linejoin="round" />
            </svg>
          </div>
        ) : (
          <ul class="garden-grid" role="list">
            {words.map((w, i) => (
              <li key={w.word}><Flower word={w.word} i={i} wiggle={wiggle === w.word} onTap={() => tap(w)} /></li>
            ))}
          </ul>
        )}
      </section>
      {days.length > 0 && (
        <section class="garden-calendar"><DayStrip days={days} /></section>
      )}
    </main>
  );
}
