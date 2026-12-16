// hear-pick: "Which one says /ship/?" She picks the printed word. Works for nonsense ("alien") words: those are said
// by sounds, then blended, because the device voice turns many of them into nearby real words.
import { useMemo, useState } from 'preact/hooks';
import { useGame, GameFrame, SpeakerIcon } from './GameFrame.jsx';
import { WordChoices, useHintSteps, diffLetters } from './parts.jsx';
import { arrange } from './shuffle.js';
import { sayAndWait } from '../lib/audio.js';
import { spansOf } from '../components/reading/graphemes.js';
import { soundOut, sayWord } from '../components/reading/sounds.js';

export default function HearPick({ item, onResult, hint, onNext }) {
  const choices = useMemo(() => arrange(item.choices ?? [], (item.choices ?? []).indexOf(item.answer)), [item]);
  const target = item.say || item.answer;
  const nonsense = item.kind === 'nonsense';
  const spans = useMemo(() => spansOf(item.answer, item.graphemes), [item]);
  const letter = String(item.answer).length === 1; // zone 0 letter-sound sweep: `say` is the sound ("mmm")
  const [lit, setLit] = useState(null);
  const sayTarget = (alive) => (letter ? sayAndWait(target) : sayWord(target, spans, { nonsense, alive, onLight: (k) => setLit(k === null ? null : { choice: 'all', span: k }) }));
  const f = useGame({
    item, onResult, hint, onNext,
    prompt: 'Which one says this?', // never print the word itself: she would match letters, not sounds
    sayPrompt: async (alive) => {
      // a letter's sound goes out as one line with the question: both load first, so she never hears half a question
      if (letter) return sayAndWait(`Which one says ${target}`);
      await sayAndWait('Which one says');
      if (alive()) await sayTarget(alive);
    },
  });

  useHintSteps(f, {
    clear: () => { setLit(null); },
    // the target's sounds, lighting the same grapheme in every choice: she compares, the answer is not shown
    sound: async (alive) => {
      if (letter) {
        setLit({ choice: 'all', span: 0 });
        await sayAndWait(target, { rate: 0.7 });
        if (alive()) setLit(null);
        return;
      }
      await soundOut(item.answer, spans, { alive, onLight: (k) => setLit(k === null ? null : { choice: 'all', span: k }) });
      if (alive()) await sayTarget(alive);
    },
    model: async (alive) => {
      await sayTarget(alive);
      if (alive()) f.speak('Tap it!');
    },
  });

  return (
    <GameFrame f={f}>
      <button type="button" class="game-panel game-hear-big" aria-label="Hear it again" onClick={f.repeatPrompt}>
        <SpeakerIcon size={88} />
      </button>
      <WordChoices
        f={f} choices={choices} answer={item.answer} lit={lit}
        glowIdx={f.step === 1 ? diffLetters(choices) : null}
      />
    </GameFrame>
  );
}
