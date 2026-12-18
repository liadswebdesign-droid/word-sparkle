// A puzzle spot: the puzzle of its kind (puzzles/index.js) over the whole screen. While a kind has no puzzle yet, or with
// the stand-in chapter (fixture.js), a card with one word to tap stands in for it.
import { useEffect, useState } from 'preact/hooks';
import { say } from '../lib/audio.js';
import { ReadingText } from '../components/reading/ReadingText.jsx';
import { PUZZLES } from './puzzles/index.js';

export function PuzzleSpot({ spot, band, seed, player, hint, onResult, onNext }) {
  const data = spot.bands[band];
  const P = data.variants ? PUZZLES[spot.kind] : null;
  return (
    <div class="adv-puzzle">
      {P ? <P data={data} band={band} seed={seed} player={player} hint={hint} onResult={onResult} onNext={onNext} /> : <StandIn line={data.say ?? spot.say} word={data.word ?? 'magic'} onResult={onResult} onNext={onNext} />}
    </div>
  );
}

function StandIn({ line, word, onResult, onNext }) {
  const [done, setDone] = useState(false);
  useEffect(() => { say(line); }, []);
  const tap = () => {
    if (done) return;
    setDone(true);
    say(word);
    onResult({ correct: true, firstTry: true, hintsUsed: 0, tappedWords: 0, totalWords: 1 });
  };
  return (
    <div class="adv-standin">
      <button type="button" class="game-choice" data-standin onClick={tap}><ReadingText text={word} size="xl" still /></button>
      {done && <button type="button" class="game-next" onClick={onNext} aria-label="Next"><span>Next</span></button>}
    </div>
  );
}
