// The level-up moment (learner.advanceIfReady): the unicorn celebrates out loud. Shared by Play and the quest screen.
// No numbers, no stage names. The stories that open with the new stage wear the NEW badge on the map. Styles:
// styles/games.css .game-levelup.
import { useEffect } from 'preact/hooks';
import { RoundButton } from './RoundButton.jsx';
import { Twinkle } from './Icon.jsx';
import { say } from '../lib/audio.js';
import { play } from '../lib/sfx.js';
import { useSettled } from '../lib/settled.js';

const BASE = import.meta.env.BASE_URL;

/** What the unicorn says when she moves up a stage. */
export const LEVEL_UP_LINE = 'Wow! You are ready for harder words! Great job!';

export function LevelUp({ line, onDone }) {
  const settled = useSettled();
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
      <RoundButton class="levelup-go" icon="check" label="Go on" onClick={settled(onDone)} />
    </div>
  );
}
