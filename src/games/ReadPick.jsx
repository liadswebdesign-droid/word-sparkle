// read-pick: she reads `text` (a word, a sentence or a short passage) and taps the matching picture (emoji).
// A passage may carry `questions` [{ say (narrated), pictures, picture }]: one picture question after another, one
// ladder for the item.
import { useMemo, useState } from 'preact/hooks';
import { useGame, GameFrame, usePlayer } from './GameFrame.jsx';
import { ChoiceTile, useHintSteps, readAlong } from './parts.jsx';
import { arrange } from './shuffle.js';
import { ReadingText } from '../components/reading/ReadingText.jsx';
import { wordInfos, focusWord } from '../components/reading/graphemes.js';
import { soundOut } from '../components/reading/sounds.js';

export default function ReadPick({ item, onResult, hint, onNext }) {
  const { isKnown } = usePlayer();
  const infos = useMemo(() => wordInfos(item.text, item.words), [item]);
  const qs = item.questions ?? [{ say: null, pictures: item.pictures ?? [], picture: item.picture }];
  const [qi, setQi] = useState(0);
  const q = qs[qi];
  const pics = useMemo(() => arrange(q.pictures, q.pictures.indexOf(q.picture)), [item, qi]);
  const f = useGame({ item, onResult, hint, onNext, prompt: qs[0].say || 'Read it. Then tap the picture!', totalWords: infos.length });
  const last = qi === qs.length - 1;
  const nextQuestion = () => {
    if (last) return;
    setQi(qi + 1);
    f.speak(qs[qi + 1].say);
  };
  const [lit, setLit] = useState(null);
  const [gold, setGold] = useState([]);
  const nonsense = item.kind === 'nonsense';

  const focus = focusWord(infos, f.glowG);
  const fw = infos[focus];
  const glowG = fw && f.glowG && fw.spans.some((s) => s.g === f.glowG) ? f.glowG : fw?.tricky;

  useHintSteps(f, {
    clear: () => { setLit(null); setGold([]); },
    sound: (alive) => soundOut(fw.text, fw.spans, { alive, onLight: (k) => setLit(k === null ? null : { word: focus, span: k }) }),
    model: (alive) => readAlong(infos.map((w) => w.text), setGold, alive, { nonsense }),
  });

  const glow = f.step === 1 && glowG ? [{ word: focus, g: glowG }] : [];
  const done = f.phase === 'celebrate' || f.phase === 'done';
  return (
    <GameFrame f={f}>
      <div class="game-panel">
        <ReadingText
          text={item.text} words={item.words} stage={item.stage} nonsense={nonsense}
          glow={glow} lit={lit} gold={done ? infos.map((_, k) => k) : gold}
          onTap={f.tapWord} isKnown={isKnown} disabled={f.phase === 'oops'}
        />
      </div>
      <div class={`game-choices game-pics game-n-${pics.length}`}>
        {pics.map((p) => (
          <ChoiceTile key={`${qi}-${p}`} f={f} k={p} word={fw?.text} correct={p === q.picture} final={last} after={nextQuestion}
            target={f.step >= 3 && p === q.picture} label={`picture ${p}`}>
            <span class="game-emoji" aria-hidden="true">{p}</span>
          </ChoiceTile>
        ))}
      </div>
    </GameFrame>
  );
}
