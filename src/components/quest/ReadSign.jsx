// Story steps where she reads a short text and taps a picture: read-sign (a sign the Muddler moved: where does it go?)
// and pick-object ("find it!": the thing named on a note, among objects scattered in a little scene). Both play
// inside the games' GameFrame, so the oops gag, the 3-step hint ladder and the celebrations are the same as in Play.
import { useMemo, useState } from 'preact/hooks';
import { useGame, GameFrame, usePlayer } from '../../games/GameFrame.jsx';
import { ChoiceTile, useHintSteps, readAlong } from '../../games/parts.jsx';
import { arrange } from '../../games/shuffle.js';
import { ReadingText } from '../reading/ReadingText.jsx';
import { wordInfos, focusWord } from '../reading/graphemes.js';
import { soundOut } from '../reading/sounds.js';

// where scattered objects sit in the pick-object scene (% of the scene), per object count
const SPOTS = {
  2: [[26, 58], [72, 42]],
  3: [[18, 62], [50, 34], [80, 64]],
  4: [[16, 40], [40, 70], [64, 34], [86, 66]],
};

function useReadText(item, f) {
  const infos = useMemo(() => wordInfos(item.text, item.words), [item]);
  const [lit, setLit] = useState(null);
  const [gold, setGold] = useState([]);
  const focus = focusWord(infos, f.glowG);
  const fw = infos[focus];
  const glowG = fw && f.glowG && fw.spans.some((s) => s.g === f.glowG) ? f.glowG : fw?.tricky;
  useHintSteps(f, {
    clear: () => { setLit(null); setGold([]); },
    sound: (alive) => soundOut(fw.text, fw.spans, { alive, onLight: (k) => setLit(k === null ? null : { word: focus, span: k }) }),
    model: async (alive) => {
      await readAlong(infos.map((w) => w.text), setGold, alive);
      if (alive()) f.speak('Tap it!');
    },
  });
  const done = f.phase === 'celebrate' || f.phase === 'done';
  return { infos, fw, lit, glow: f.step === 1 && glowG ? [{ word: focus, g: glowG }] : [], gold: done ? infos.map((_, k) => k) : gold };
}

export function ReadSign({ item, onResult, hint, onNext }) {
  const { isKnown } = usePlayer();
  const pics = useMemo(() => arrange(item.pictures, item.pictures.indexOf(item.picture)), [item]);
  const f = useGame({ item, onResult, hint, onNext, prompt: item.say || 'Read the sign. Where does it go?', totalWords: wordInfos(item.text, item.words).length });
  const r = useReadText(item, f);
  const done = f.phase === 'celebrate' || f.phase === 'done';
  return (
    <GameFrame f={f}>
      <div class={`quest-sign ${done ? 'is-fixed' : ''}`}>
        <div class="quest-sign-board">
          <ReadingText text={item.text} words={item.words} stage={item.stage} glow={r.glow} lit={r.lit} gold={r.gold}
            onTap={f.tapWord} isKnown={isKnown} disabled={f.phase === 'oops'} />
        </div>
        <span class="quest-sign-post" aria-hidden="true" />
      </div>
      <div class={`game-choices game-pics game-n-${pics.length}`}>
        {pics.map((p) => (
          <ChoiceTile key={p} f={f} k={p} word={r.fw?.text} correct={p === item.picture}
            target={f.step >= 3 && p === item.picture} label={`picture ${p}`}>
            <span class="game-emoji" aria-hidden="true">{p}</span>
          </ChoiceTile>
        ))}
      </div>
    </GameFrame>
  );
}

export function PickObject({ item, onResult, hint, onNext }) {
  const { isKnown } = usePlayer();
  const pics = useMemo(() => arrange(item.pictures, item.pictures.indexOf(item.picture)), [item]);
  const spots = SPOTS[pics.length] ?? SPOTS[3];
  const f = useGame({
    item, onResult, hint, onNext, prompt: item.say || 'Read the note. Then find it!',
    totalWords: wordInfos(item.text, item.words).length,
  });
  const r = useReadText(item, f);
  return (
    <GameFrame f={f}>
      <div class="quest-note">
        <span class="quest-note-find" aria-hidden="true">?</span>
        <ReadingText text={item.text} words={item.words} stage={item.stage} glow={r.glow} lit={r.lit} gold={r.gold}
          onTap={f.tapWord} isKnown={isKnown} disabled={f.phase === 'oops'} />
      </div>
      <div class="quest-scene">
        {pics.map((p, i) => (
          <div key={p} class="quest-spot" style={{ left: `${spots[i][0]}%`, top: `${spots[i][1]}%`, '--i': i }}>
            <ChoiceTile f={f} k={p} word={r.fw?.text} correct={p === item.picture} class="quest-object"
              target={f.step >= 3 && p === item.picture} label={`picture ${p}`}>
              <span class="game-emoji" aria-hidden="true">{p}</span>
            </ChoiceTile>
          </div>
        ))}
      </div>
    </GameFrame>
  );
}
