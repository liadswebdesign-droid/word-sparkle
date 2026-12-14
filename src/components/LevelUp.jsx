// The level-up moment (learner.advanceIfReady): the unicorn celebrates out loud. Shared by Play and the quest screen.
// No numbers, no stage names; the new map place (zone === the new stage) is named when there is one. Styles:
// styles/games.css .game-levelup.
import { useEffect } from 'preact/hooks';
import { RoundButton } from './RoundButton.jsx';
import { Twinkle } from './Icon.jsx';
import { say } from '../lib/audio.js';
import { play } from '../lib/sfx.js';
import { PLACES } from '../lib/places.js';

const BASE = import.meta.env.BASE_URL;

/** What the unicorn says when she moves up to stage `to`. */
export function levelUpLine(to) {
  const place = PLACES.find((p) => p.zone === to);
  return `Wow! You are ready for harder words! ${place ? `A new place opened on the map: the ${place.art}!` : 'Great job!'}`;
}

export function LevelUp({ line, onDone }) {
  useEffect(() => {
    play('sparkle');
    say(line);
  }, []);
  return (
    <div class="game-levelup" role="dialog" aria-label="Well done">
      <div class="levelup-stars" aria-hidden="true">
        {[0, 1, 2, 3, 4, 5].map((i) => <Twinkle key={i} size={48} />)}
      </div>
      <img src={`${BASE}art/char-unicorn.webp`} alt="" width="220" height="295" draggable={false} />
      <p class="game-bubble reading">{line}</p>
      <RoundButton class="levelup-go" icon="check" label="Go on" onClick={onDone} />
    </div>
  );
}
