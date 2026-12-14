// The end of a quest: the payoff line (narrated, usually the Muddler's), then what rewards.onQuestDone paid: sparkles
// (only on her first finish) and a surprise gift when there is one (rewards' GiftReveal: the gift is already hers, so
// closing or leaving never loses it). Nothing is shown for a null gift.
import { useEffect, useState } from 'preact/hooks';
import { GiftReveal } from '../rewards/GiftReveal.jsx';
import { play } from '../../lib/sfx.js';
import { AvatarImg } from '../AvatarImg.jsx';
import { Twinkle } from '../Icon.jsx';
import { usePlayer } from '../../games/GameFrame.jsx';
import { sayAndWait, hush } from '../../lib/audio.js';
import { CharArt } from './CharArt.jsx';

export function QuestEnd({ quest, reward, onDone }) {
  const { recipe } = usePlayer();
  const payoff = quest.payoff ?? { speaker: 'unicorn', say: 'You did it! The town is a bit less muddled now.' };
  const sparkles = Number(reward?.sparkles) || 0;
  const gift = reward?.gift ?? null;
  const size = Math.round(Math.max(220, Math.min(320, (typeof window !== 'undefined' ? window.innerHeight : 800) * 0.38)));

  const [giftOpen, setGiftOpen] = useState(false); // the reveal overlay, once the payoff line has been said

  useEffect(() => {
    let live = true;
    (async () => {
      await sayAndWait(payoff.say);
      if (live && sparkles > 0) {
        play('sparkle');
        await sayAndWait(`You earned ${sparkles} sparkles!`);
      }
      if (live && gift) setGiftOpen(true);
    })();
    return () => {
      live = false;
      hush();
    };
  }, []);

  return (
    <div class="quest-end">
      <div class="quest-end-cast">
        <CharArt id={payoff.speaker} height={Math.round(size * 0.95)} class="quest-end-speaker" />
        <div class="game-avatar quest-end-me" style={{ '--av-size': `${size}px` }}>
          {recipe && <AvatarImg recipe={recipe} expr="giggle" size={size} title="you" />}
        </div>
      </div>
      <div class="quest-end-card">
        <p class="quest-speech quest-end-line">{payoff.say}</p>
        {(sparkles > 0 || gift) && (
          <div class="quest-end-prizes">
            {sparkles > 0 && (
              <span class="quest-end-sparkles" aria-label={`${sparkles} sparkles`}>
                {Array.from({ length: Math.min(sparkles, 6) }, (_, i) => (
                  <span key={i} class="quest-end-twinkle" style={{ '--i': i }}><Twinkle size={44} /></span>
                ))}
                <b>+{sparkles}</b>
              </span>
            )}
            {gift && !giftOpen && (
              <button type="button" class="quest-end-gift" aria-label="Open your surprise gift" onClick={() => setGiftOpen(true)}>
                <span class="quest-end-gift-box" aria-hidden="true">🎁</span>
              </button>
            )}
          </div>
        )}
        <button type="button" class="game-next quest-end-btn" onClick={onDone} aria-label="Back to the map">
          <span>Map</span>
          <svg width="40" height="40" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="4"
            stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 7l9 9-9 9M8 16h13" /></svg>
        </button>
      </div>
      {gift && giftOpen && <GiftReveal gift={gift} onDone={() => setGiftOpen(null)} />}
    </div>
  );
}
