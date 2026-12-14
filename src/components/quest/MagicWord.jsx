// magic-word: word-spells. The narrator says what should happen ("make the buns warm and steamy"), never the word;
// she reads the spell cards and taps one, and the card does exactly what it says to the target: the right word makes
// it happen (the buns steam), a wrong word plays its own effect (the buns hop) while the world's oops gag runs, then
// the same 3-step hint ladder as every game (GameFrame).
import { useMemo, useState } from 'preact/hooks';
import { useGame, GameFrame } from '../../games/GameFrame.jsx';
import { WordChoices, useHintSteps, soundOutEach, diffLetters } from '../../games/parts.jsx';
import { arrange } from '../../games/shuffle.js';
import { sayAndWait } from '../../lib/audio.js';
import { CharArt, isCharacter } from './CharArt.jsx';

export function MagicWord({ item, onResult, hint, onNext }) {
  const choices = useMemo(() => arrange(item.choices, item.choices.indexOf(item.answer)), [item]);
  const f = useGame({ item, onResult, hint, onNext, prompt: item.say });
  const [lit, setLit] = useState(null);
  useHintSteps(f, {
    clear: () => setLit(null),
    sound: (alive) => soundOutEach(choices, setLit, alive),
    model: async (alive) => {
      await sayAndWait(item.say);
      if (alive()) await sayAndWait(item.answer, { rate: 0.8 });
      if (alive()) f.speak('Tap it!');
    },
  });

  const fx = f.wrongKey ? item.effects[f.wrongKey] || 'wobble' : f.rightKey ? item.effects[item.answer] : null;
  return (
    <GameFrame f={f}>
      <div class="quest-magic">
        <div class={`quest-target ${fx ? `quest-fx-${fx}` : ''} ${f.rightKey ? 'is-spelled' : ''}`} key={fx || 'still'}>
          {isCharacter(item.target)
            ? <CharArt id={item.target} height={190} />
            : item.art
              ? <img class="quest-target-art" src={`${import.meta.env.BASE_URL}art/${item.art}.webp`} alt="" width="200" height="200" draggable={false} />
              : <span class="quest-target-emoji" aria-hidden="true">{item.target}</span>}
          <span class="quest-fx-layer" aria-hidden="true" />
        </div>
      </div>
      <WordChoices
        f={f} choices={choices} answer={item.answer} lit={lit}
        glowIdx={f.step === 1 ? diffLetters(choices) : null}
        consequenceFor={(c) => item.oops?.[c]}
      />
    </GameFrame>
  );
}
