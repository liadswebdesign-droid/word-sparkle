// trap: a sentence with a ___ gap and trap-word choices (was/saw, of/off; homophones later). A wrong pick drops into
// the gap and the companion narrates its literal consequence (`oops[choice]`), then the gap empties again.
// Look-again hint: a left-to-right tracking line under each choice and the first letter glows (read from here).
import { useMemo, useState } from 'preact/hooks';
import { useGame, GameFrame, usePlayer } from './GameFrame.jsx';
import { WordChoices, useHintSteps, readAlong, soundOutEach } from './parts.jsx';
import { arrange } from './shuffle.js';
import { ReadingText } from '../components/reading/ReadingText.jsx';
import { wordInfos } from '../components/reading/graphemes.js';

export default function Trap({ item, onResult, hint, onNext }) {
  const { isKnown } = usePlayer();
  const infos = useMemo(() => wordInfos(item.text, item.words), [item]);
  const choices = useMemo(() => arrange(item.choices ?? [], (item.choices ?? []).indexOf(item.answer)), [item]);
  const f = useGame({ item, onResult, hint, onNext, prompt: 'Which word fits?', totalWords: infos.length });
  const [lit, setLit] = useState(null);
  const [gold, setGold] = useState([]);
  const [modelFill, setModelFill] = useState(false);

  useHintSteps(f, {
    clear: () => { setLit(null); setGold([]); setModelFill(false); },
    sound: (alive) => soundOutEach(choices, setLit, alive),
    model: async (alive) => {
      setModelFill(true);
      // read the sentence with the answer in the gap (the gap is not a tagged word, so say it in place)
      const words = item.text.replace(/_{3,}/, item.answer).split(/\s+/).map((w) => w.replace(/[^A-Za-z']/g, '')).filter(Boolean);
      await readAlong(words, (g) => setGold(g.map((k) => mapIndex(item.text, k))), alive);
      if (alive()) {
        setModelFill(false);
        f.speak('Tap it!');
      }
    },
  });

  const done = f.phase === 'celebrate' || f.phase === 'done';
  const gap = done ? { text: item.answer, state: 'right' }
    : f.wrongKey ? { text: f.wrongKey, state: 'wrong' }
      : modelFill ? { text: item.answer, state: 'model' } : { state: 'empty' };

  return (
    <GameFrame f={f}>
      <div class="game-panel">
        <ReadingText
          text={item.text} words={item.words} stage={item.stage} gap={gap}
          gold={done ? infos.map((_, k) => k) : gold} onTap={f.tapWord} isKnown={isKnown} disabled={f.phase === 'oops'}
        />
      </div>
      <WordChoices
        f={f} choices={choices} answer={item.answer} lit={lit}
        glowIdx={f.step === 1 ? [0] : null} tracking={f.step === 1}
        consequenceFor={(c) => (c !== item.answer ? item.oops?.[c] : undefined)}
      />
    </GameFrame>
  );
}

// readAlong counts the gap as a word; ReadingText's word indices skip it. Map back (the gap itself lights nothing).
function mapIndex(text, k) {
  const toks = text.split(/\s+/).filter((t) => /[A-Za-z_]/.test(t));
  const gapAt = toks.findIndex((t) => /_{3,}/.test(t));
  if (gapAt < 0 || k < gapAt) return k;
  return k === gapAt ? -1 : k - 1;
}
