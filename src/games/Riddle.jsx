// riddle: Riddle Door. She reads an "I am..." riddle and types the answer; `explain` is narrated after. An answer that is
// not one word ("all of them", lib/typed.js) is picked from the choices.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useGame, GameFrame, usePlayer } from './GameFrame.jsx';
import { WordChoices, useHintSteps, readAlong, soundOutEach } from './parts.jsx';
import { arrange } from './shuffle.js';
import { sayAndWait } from '../lib/audio.js';
import { ReadingText } from '../components/reading/ReadingText.jsx';
import { wordInfos, focusWord } from '../components/reading/graphemes.js';
import { loadPlayData } from '../play/data.js';
import { dictOf } from '../play/dict.js';
import { isTyped, typedPart } from '../lib/typed.js';
import { useTyping } from '../components/typing/useTyping.js';
import { Keyboard } from '../components/typing/Keyboard.jsx';
import { TypeSlots, ReadCards, CARDS_LINE } from '../components/typing/TypeSlots.jsx';

export const DIFFERENT_WORD = "Good idea! It's a different word.";

export default function Riddle(props) {
  return isTyped(props.item) ? <Type {...props} /> : <Pick {...props} />;
}

/** The look-again hint: the tricky part of the riddle's hardest word glows. */
function glowOf(f, infos) {
  const focus = focusWord(infos, f.glowG);
  const fw = infos[focus];
  const g = fw && f.glowG && fw.spans.some((s) => s.g === f.glowG) ? f.glowG : fw?.tricky;
  return f.step === 1 && g ? [{ word: focus, g }] : [];
}

function Type({ item, onResult, hint, onNext }) {
  const { isKnown, isReal } = usePlayer();
  const infos = useMemo(() => wordInfos(item.text, item.words), [item]);
  const choices = useMemo(() => arrange(item.choices ?? [], (item.choices ?? []).indexOf(item.answer)), [item]);
  const given = item.answer.slice(0, -typedPart(item.answer).length).trim(); // "a" of "a glove"
  const dict = useRef(null); // the word list, to know a real word from a slip of the fingers
  useEffect(() => { loadPlayData().then((d) => { dict.current = dictOf(d); }).catch(() => {}); }, []);
  const f = useGame({ item, onResult, hint, onNext, prompt: 'Read the riddle. What am I?', totalWords: infos.length, typed: true });
  const t = useTyping(f, item, {
    praise: item.explain,
    onWrong: (w) => ((dict.current?.isWord(w.toLowerCase()) || isReal(w)) ? { consequence: DIFFERENT_WORD } : undefined),
    afterSounds: () => f.speak(CARDS_LINE),
  });
  const done = f.phase === 'celebrate' || f.phase === 'done';
  return (
    <GameFrame f={f} keys={<Keyboard t={t} waiting={f.locked} />}>
      <div class="game-panel game-panel-door">
        <ReadingText
          text={item.text} words={item.words} stage={item.stage} glow={glowOf(f, infos)}
          gold={done ? infos.map((_, k) => k) : []} onTap={f.tapWord} isKnown={isKnown} disabled={f.phase === 'oops'}
        />
      </div>
      <TypeSlots f={f} t={t} article={given} />
      {f.step === 2 && !done && <ReadCards choices={choices} />}
    </GameFrame>
  );
}

function Pick({ item, onResult, hint, onNext }) {
  const { isKnown } = usePlayer();
  const infos = useMemo(() => wordInfos(item.text, item.words), [item]);
  const choices = useMemo(() => arrange(item.choices ?? [], (item.choices ?? []).indexOf(item.answer)), [item]);
  const f = useGame({ item, onResult, hint, onNext, prompt: 'Read the riddle. What am I?', totalWords: infos.length });
  const [lit, setLit] = useState(null);
  const [gold, setGold] = useState([]);
  const glow = glowOf(f, infos);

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
          glow={glow}
          gold={done ? infos.map((_, k) => k) : gold} onTap={f.tapWord} isKnown={isKnown} disabled={f.phase === 'oops'}
        />
      </div>
      <WordChoices f={f} choices={choices} answer={item.answer} lit={lit} praise={item.explain} size="lg" />
    </GameFrame>
  );
}
