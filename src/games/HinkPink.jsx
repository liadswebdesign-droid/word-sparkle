// hink-pink: a narrated clue ("a pig that is big") and a rhyming pair ("big pig") that she types; the tap version
// (lib/typed.js says which) shows rhyming-pair choices. A warm-up.
import { useMemo, useRef, useState } from 'preact/hooks';
import { useGame, GameFrame, SpeakerIcon } from './GameFrame.jsx';
import { WordChoices, useHintSteps, soundOutEach } from './parts.jsx';
import { arrange } from './shuffle.js';
import { sayAndWait } from '../lib/audio.js';
import { wordInfos } from '../components/reading/graphemes.js';
import { isTyped } from '../lib/typed.js';
import { useTyping } from '../components/typing/useTyping.js';
import { Keyboard } from '../components/typing/Keyboard.jsx';
import { TypeSlots, ReadCards, CARDS_LINE } from '../components/typing/TypeSlots.jsx';

export default function HinkPink(props) {
  return isTyped(props.item) ? <Type {...props} /> : <Pick {...props} />;
}

function Type({ item, onResult, hint, onNext }) {
  const choices = useMemo(() => arrange(item.choices ?? [], (item.choices ?? []).indexOf(item.answer)), [item]);
  const asked = useRef(false);
  const ask = 'Type two words that rhyme!';
  // the clue is narrated only, never printed: it may hold one of the words
  const f = useGame({
    item, onResult, hint, onNext, prompt: `Listen to the clue! ${ask}`, typed: true,
    sayPrompt: async (alive) => {
      await sayAndWait(item.say);
      if (alive() && !asked.current) await sayAndWait(ask);
      asked.current = true;
    },
  });
  const t = useTyping(f, item, { afterSounds: () => f.speak(CARDS_LINE) });
  const done = f.phase === 'celebrate' || f.phase === 'done';
  return (
    <GameFrame f={f} keys={<Keyboard t={t} waiting={f.locked} />}>
      <button type="button" class="game-panel game-hear-big" aria-label="Hear the clue again" onClick={f.repeatPrompt}>
        {item.picture ? <span class="game-emoji" aria-hidden="true">{item.picture}</span> : <SpeakerIcon size={88} />}
      </button>
      <TypeSlots f={f} t={t} />
      {f.step === 2 && !done && <ReadCards choices={choices} />}
    </GameFrame>
  );
}

function Pick({ item, onResult, hint, onNext }) {
  const choices = useMemo(() => arrange(item.choices ?? [], (item.choices ?? []).indexOf(item.answer)), [item]);
  const tricky = useMemo(() => wordInfos(item.answer).map((w) => w.tricky).find(Boolean) ?? null, [item]);
  // the clue is narrated only (its words could be matched by sight)
  const f = useGame({ item, onResult, hint, onNext, prompt: 'Listen to the clue!', sayPrompt: () => sayAndWait(item.say) });
  const [lit, setLit] = useState(null);

  useHintSteps(f, {
    clear: () => { setLit(null); },
    sound: (alive) => soundOutEach(choices, setLit, alive),
    model: async (alive) => {
      await sayAndWait(item.answer, { rate: 0.8 });
      if (alive()) f.speak('Tap it!');
    },
  });

  return (
    <GameFrame f={f}>
      <button type="button" class="game-panel game-hear-big" aria-label="Hear the clue again" onClick={f.repeatPrompt}>
        {item.picture ? <span class="game-emoji" aria-hidden="true">{item.picture}</span> : <SpeakerIcon size={88} />}
      </button>
      <WordChoices
        f={f} choices={choices} answer={item.answer} lit={lit} size="lg"
        glowG={f.step === 1 ? tricky : null}
      />
    </GameFrame>
  );
}
