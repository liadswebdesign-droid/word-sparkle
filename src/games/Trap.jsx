// trap: a sentence with a ___ gap and trap words (was/saw, of/off; homophones later). She hears the whole sentence and
// types the word it needs; the trap words themselves are not shown. Typing one of them drops it into the gap and the
// companion narrates its literal consequence (`oops[choice]`), then the gap empties again.
// The tap version (lib/typed.js says which) shows the trap words as choices. Its look-again hint: a left-to-right tracking line under each choice and the first letter glows (read from here).
import { useMemo, useRef, useState } from 'preact/hooks';
import { useGame, GameFrame, usePlayer } from './GameFrame.jsx';
import { WordChoices, useHintSteps, readAlong, soundOutEach } from './parts.jsx';
import { arrange } from './shuffle.js';
import { ReadingText } from '../components/reading/ReadingText.jsx';
import { wordInfos } from '../components/reading/graphemes.js';
import { sayAndWait } from '../lib/audio.js';
import { isTyped } from '../lib/typed.js';
import { useTyping } from '../components/typing/useTyping.js';
import { Keyboard } from '../components/typing/Keyboard.jsx';
import { TypeSlots } from '../components/typing/TypeSlots.jsx';

const GAP = /_{3,}/;

export default function Trap(props) {
  return isTyped(props.item) ? <Type {...props} /> : <Pick {...props} />;
}

function Type({ item, onResult, hint, onNext }) {
  const { isKnown } = usePlayer();
  const infos = useMemo(() => wordInfos(item.text, item.words), [item]);
  const asked = useRef(false);
  const prompt = 'Type the missing word!';
  const f = useGame({
    item, onResult, hint, onNext, prompt, totalWords: infos.length, typed: true,
    sayPrompt: async (alive) => {
      if (!asked.current) await sayAndWait(prompt);
      asked.current = true;
      if (alive()) await sayAndWait(item.text.replace(GAP, item.answer));
    },
  });
  const t = useTyping(f, item, {
    grow: true,
    onWrong: (word) => {
      const consequence = item.oops?.[item.choices?.find((c) => c.toLowerCase() === word.toLowerCase())];
      // a few consequences say the answer too ("a witch"): the bubble leaves it out
      return consequence && { consequence, shown: consequence.replace(new RegExp(`\\b${item.answer}\\b`, 'gi'), '___') };
    },
  });
  const done = f.phase === 'celebrate' || f.phase === 'done';
  const gap = done ? { text: t.word, state: 'right' }
    : f.wrongKey ? { text: f.wrongKey, state: 'wrong' }
      : t.model ? { text: item.answer, state: 'model' } : { text: t.word, state: 'empty' };
  return (
    <GameFrame f={f} keys={<Keyboard t={t} waiting={f.locked} />}>
      <div class="game-panel">
        <ReadingText
          text={item.text} words={item.words} stage={item.stage} gap={gap}
          gold={done ? infos.map((_, k) => k) : []} onTap={f.tapWord} isKnown={isKnown} disabled={f.phase === 'oops'}
        />
      </div>
      <TypeSlots f={f} t={t} />
    </GameFrame>
  );
}

function Pick({ item, onResult, hint, onNext }) {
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
      const words = item.text.replace(GAP, item.answer).split(/\s+/).map((w) => w.replace(/[^A-Za-z']/g, '')).filter(Boolean);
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
  const gapAt = toks.findIndex((t) => GAP.test(t));
  if (gapAt < 0 || k < gapAt) return k;
  return k === gapAt ? -1 : k - 1;
}
