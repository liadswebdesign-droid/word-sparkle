// joke: Joke Box. She reads the joke; the pun word glows; "What are the two meanings?" Two picture cards, one per
// meaning: tapping a card narrates its meaning (the explain step). Both found = done. No wrong path exists here:
// the learning is in reading the joke and linking each meaning to its picture.
import { useMemo, useState } from 'preact/hooks';
import { useGame, GameFrame, usePlayer } from './GameFrame.jsx';
import { arrange } from './shuffle.js';
import { ReadingText } from '../components/reading/ReadingText.jsx';
import { wordInfos } from '../components/reading/graphemes.js';

export default function Joke({ item, onResult, hint, onNext }) {
  const { isKnown } = usePlayer();
  const infos = useMemo(() => wordInfos(item.text, item.words), [item]);
  const cards = useMemo(() => arrange((item.pictures ?? []).map((p, i) => ({ p, i })), -1), [item]);
  const pun = String(item.answer ?? '').toLowerCase();
  const punIdx = infos.map((w, k) => (w.text.toLowerCase() === pun ? k : -1)).filter((k) => k >= 0);
  const f = useGame({
    item, onResult, hint, onNext, totalWords: infos.length,
    prompt: 'Read the joke. What are the two meanings?',
  });
  const [found, setFound] = useState([]);

  async function open(c, el) {
    if (f.locked || found.includes(c.i)) return;
    const next = [...found, c.i];
    setFound(next);
    const meaning = item.meanings?.[c.i];
    if (next.length < cards.length) {
      if (meaning) f.speak(meaning);
      return;
    }
    // the second meaning, then the optional narrated `explain` (why it is funny)
    f.right('both', { el, word: item.answer, praise: [meaning, item.explain].filter(Boolean).join(' ') });
  }

  const done = f.phase === 'celebrate' || f.phase === 'done';
  return (
    <GameFrame f={f}>
      <div class="game-panel">
        <ReadingText
          text={item.text} words={item.words} stage={item.stage}
          gold={done ? infos.map((_, k) => k) : found.length ? punIdx : []}
          onTap={f.tapWord} isKnown={isKnown}
        />
      </div>
      <div class={`game-choices game-pics game-n-${cards.length}`}>
        {cards.map((c) => (
          <button
            key={c.i} type="button" data-choice={c.p}
            class={`game-choice game-card ${found.includes(c.i) ? 'is-found' : ''}`}
            aria-label={`meaning ${c.i + 1}`} onClick={(e) => open(c, e.currentTarget)}
          >
            <span class="game-emoji" aria-hidden="true">{c.p}</span>
          </button>
        ))}
      </div>
    </GameFrame>
  );
}
