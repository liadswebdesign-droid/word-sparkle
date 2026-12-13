// riddle: Riddle Door. She reads an "I am..." riddle and picks the answer word; `explain` is narrated after.
import { useMemo, useState } from 'preact/hooks';
import { useGame, GameFrame, usePlayer } from './GameFrame.jsx';
import { WordChoices, useHintSteps, readAlong, soundOutEach } from './parts.jsx';
import { arrange } from './shuffle.js';
import { sayAndWait } from '../lib/audio.js';
import { ReadingText } from '../components/reading/ReadingText.jsx';
import { wordInfos, focusWord } from '../components/reading/graphemes.js';

export default function Riddle({ item, onResult, hint, onNext }) {
  const { isKnown } = usePlayer();
  const infos = useMemo(() => wordInfos(item.text, item.words), [item]);
  const choices = useMemo(() => arrange(item.choices ?? [], (item.choices ?? []).indexOf(item.answer)), [item]);
  const f = useGame({ item, onResult, hint, onNext, prompt: 'Read the riddle. What am I?', totalWords: infos.length });
  const [lit, setLit] = useState(null);
  const [gold, setGold] = useState([]);
  const focus = focusWord(infos, f.glowG);
  const fw = infos[focus];
  const glowG = fw && f.glowG && fw.spans.some((s) => s.g === f.glowG) ? f.glowG : fw?.tricky;

  useHintSteps(f, {
    clear: () => { setLit(null); setGold([]); },
    sound: (alive) => soundOutEach(choices, setLit, alive),
    model: async (alive) => {
      await readAlong(infos.map((w) => w.text), setGold, alive);
      if (alive()) await sayAndWait(item.answer);
      if (alive()) f.speak('Tap it!');
    },
  });

  const done = f.phase === 'celebrate' || f.phase === 'done';
  return (
    <GameFrame f={f}>
      <div class="game-panel game-panel-door">
        <ReadingText
          text={item.text} words={item.words} stage={item.stage}
          glow={f.step === 1 && glowG ? [{ word: focus, g: glowG }] : []}
          gold={done ? infos.map((_, k) => k) : gold} onTap={f.tapWord} isKnown={isKnown} disabled={f.phase === 'oops'}
        />
      </div>
      <WordChoices f={f} choices={choices} answer={item.answer} lit={lit} praise={item.explain} size="lg" />
    </GameFrame>
  );
}
