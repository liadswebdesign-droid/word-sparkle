// silly: Silly Sentence Spotter. Two or three sentences; she reads them (tap any word for help) and taps the silly
// one's button. `explain` is narrated after she finds it.
import { useMemo, useState } from 'preact/hooks';
import { useGame, GameFrame, usePlayer } from './GameFrame.jsx';
import { ChoiceTile, useHintSteps, readAlong } from './parts.jsx';
import { arrange } from './shuffle.js';
import { ReadingText } from '../components/reading/ReadingText.jsx';
import { wordInfos, focusWord, tokenize } from '../components/reading/graphemes.js';
import { soundOut } from '../components/reading/sounds.js';

export default function Silly({ item, onResult, hint, onNext }) {
  const { isKnown } = usePlayer();
  // the build tags `text` (when given) and then each sentence into one `words` list: cut it back per sentence
  const rows = useMemo(() => {
    const count = (t) => tokenize(t).filter((x) => x.wi >= 0).length;
    let at = item.text ? count(item.text) : 0;
    const list = (item.sentences ?? []).map((text, i) => {
      const n = count(text);
      const words = item.words?.slice(at, at + n);
      at += n;
      return { text, i, words, infos: wordInfos(text, words) };
    });
    return arrange(list, item.silly);
  }, [item]);
  const total = rows.reduce((n, r) => n + r.infos.length, 0);
  const f = useGame({ item, onResult, hint, onNext, prompt: 'Read them. Which one is silly?', totalWords: total });
  const [lit, setLit] = useState(null); // { row, word, span }
  const [gold, setGold] = useState(null); // { row, words }

  useHintSteps(f, {
    clear: () => { setLit(null); setGold(null); },
    sound: async (alive) => {
      for (const r of rows) {
        const k = focusWord(r.infos);
        const w = r.infos[k];
        if (!w) continue;
        const ok = await soundOut(w.text, w.spans, { alive, onLight: (s) => setLit(s === null ? null : { row: r.i, word: k, span: s }) });
        if (!ok) return;
      }
      setLit(null);
    },
    model: async (alive) => {
      const r = rows.find((x) => x.i === item.silly);
      await readAlong(r.infos.map((w) => w.text), (words) => setGold({ row: r.i, words }), alive);
      if (alive()) f.speak('That one is silly. Tap it!');
    },
  });

  const done = f.phase === 'celebrate' || f.phase === 'done';
  return (
    <GameFrame f={f}>
      <div class="game-silly-list">
        {rows.map((r) => {
          const fk = focusWord(r.infos);
          return (
            <div key={r.i} class={`game-silly-row ${f.wrongKey === r.i ? 'is-muddled' : ''} ${done && r.i === item.silly ? 'is-right' : ''}`}>
              <ReadingText
                text={r.text} words={r.words} size="lg"
                glow={f.step === 1 && r.infos[fk] ? [{ word: fk, g: r.infos[fk].tricky }] : []}
                lit={lit && lit.row === r.i ? { word: lit.word, span: lit.span } : null}
                gold={done && r.i === item.silly ? r.infos.map((_, k) => k) : gold?.row === r.i ? gold.words : []}
                onTap={(w) => f.tapWord(`${r.i}:${w}`)} isKnown={isKnown} disabled={f.phase === 'oops'}
              />
              <ChoiceTile f={f} k={r.i} correct={r.i === item.silly} praise={item.explain} target={f.step >= 3 && r.i === item.silly}
                class="game-silly-pick" label="This one is silly">
                <span class="game-emoji" aria-hidden="true">🤪</span>
              </ChoiceTile>
            </div>
          );
        })}
      </div>
    </GameFrame>
  );
}
