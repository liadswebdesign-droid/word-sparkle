// code: the crystal door. The signs on the door stand for letters; the list on the wall tells which (band 2), tells only
// some and solved words the rest (band 5), or plays a trick that she reads (band 8). She types the word on the app's own
// keyboard; every letter lands under its crystal.
import { useMemo, useRef, useState } from 'preact/hooks';
import { play } from '../../lib/sfx.js';
import { Keyboard } from '../../components/typing/Keyboard.jsx';
import { canCheck, createTyping, erase, hasGap, isAnswer, lookAgain, press } from '../../components/typing/typing.js';
import { ReadingText } from '../../components/reading/ReadingText.jsx';
import { placeOf, signAt } from './code-logic.js';
import { pause, PuzzleFrame, usePuzzle } from './frame.jsx';
import { Crystal } from './Pic.jsx';
import { pickVariant } from './variant.js';

const FILL_IT = 'Fill in all the letters!'; // the same two lines as in every typed game
const TYPE_IT = 'Now you type it!';
const NOT_YET = 'The door wiggles and giggles, but it stays shut.';
const LOOK = 'Look at the crystal that glows. Can you find its letter?';
const LOOK_TRICK = 'Read the trick again. Then look at the crystal that glows.';
const TOGETHER = "Let's do this one together. Here is its letter!";
const SHOW_MS = 2600;

export function Code({ data, seed, onResult, onNext }) {
  const puzzle = useMemo(() => pickVariant(data.variants, seed), [data]);
  const { key, solved = [], rule, door, answer, pic, text } = puzzle;
  const start = () => createTyping(answer);
  const now = useRef(null); // the truth: two keys pressed between two renders must both count
  now.current ??= start();
  const [s, draw] = useState(now.current);
  const set = (x) => { if (x === now.current) return false; now.current = x; draw(x); return true; };
  const [model, setModel] = useState(false);
  const [lifted, setLifted] = useState(null);
  const [nudge, setNudge] = useState(0);
  const [hot, setHot] = useState(null); // { i, found }: the letter a hint points at; found: where it stands on the wall glows too
  const [ruleGlow, setRuleGlow] = useState(false);
  const run = useRef(0);

  const p = usePuzzle({ data, onResult, onNext, typed: true, totalWords: text.split(/\s+/).length, onHint: hint });

  async function hint(step) {
    const id = ++run.current;
    setModel(false);
    const i = now.current.slots.findIndex((ch, k) => !now.current.kept[k]);
    setRuleGlow(step === 1 && !!rule);
    if (i < 0) return;
    if (step === 1) { setHot({ i, found: false }); p.speak(rule ? LOOK_TRICK : LOOK); return; }
    if (step === 2) {
      // one letter together: it lands in its place and stays
      const x = now.current;
      setHot({ i, found: true });
      p.speak(TOGETHER);
      set({ ...x, slots: x.slots.map((ch, k) => (k === i ? answer[i] : ch)), kept: x.kept.map((v, k) => v || k === i) });
      play('pop');
      return;
    }
    setHot(null);
    set(start());
    setModel(true);
    await Promise.all([p.speakAndWait(answer), pause(SHOW_MS)]);
    if (id !== run.current || !p.live.current) return;
    setModel(false);
    p.speak(TYPE_IT);
  }

  const act = (fn) => {
    if (p.isLocked()) return;
    p.touch();
    if (model) { run.current++; setModel(false); }
    if (set(fn(now.current))) play('tap');
  };
  function check() {
    if (p.isLocked() || !canCheck(now.current)) return;
    if (hasGap(now.current)) { setNudge((n) => n + 1); p.speak(FILL_IT); return; }
    if (isAnswer(now.current)) { setHot(null); setRuleGlow(false); p.win(); return; }
    p.miss(async () => {
      play('oops');
      setNudge((n) => n + 1);
      const before = now.current;
      await Promise.all([p.speakAndWait(NOT_YET), pause(900)]);
      if (!p.live.current) return;
      const after = lookAgain(before);
      set(after);
      setLifted(before.slots.map((ch, k) => (ch && !after.slots[k] ? ch : '')));
      setTimeout(() => p.live.current && setLifted(null), 420);
    });
  }
  const t = { ready: canCheck(s), apostrophe: false, press: (ch) => act((x) => press(x, ch)), erase: () => act(erase), check };

  const done = p.phase === 'done';
  const hotSign = hot && signAt(puzzle, hot.i);
  const shift = rule?.shift ?? 0;
  const keyAt = hotSign ? key.findIndex(([x]) => x === hotSign) : -1;
  // a row for the slots: the letters stand where their crystals stand, so "from right to left" is typed that way too
  const places = door.map((_, d) => placeOf(puzzle, d));
  const next = p.locked || model ? -1 : s.slots.indexOf('');
  return (
    <PuzzleFrame p={p} kind="code">
      <div class="advp-wall">
        <ul class="advp-key" role="list" style={{ '--n': key.length }}>
          {key.map(([sign, letter], k) => (
            <li key={sign} class={`advp-pair ${hot?.found && k === keyAt ? 'is-glow' : ''}`}>
              <Crystal sign={sign} />
              <b class={hot?.found && k === keyAt + shift && keyAt >= 0 ? 'is-hit' : ''}>{letter}</b>
            </li>
          ))}
        </ul>
        <div class="advp-mid">
          <div class={`advp-sign ${ruleGlow ? 'is-glow' : ''}`}><ReadingText text={text} words={puzzle.words} size="md" onTap={(w) => p.tapWord(w)} /></div>
          {solved.length > 0 && (
            <ul class="advp-solved" role="list">
              {solved.map((x) => (
                <li key={x.word}>
                  <span class="advp-gems">{x.signs.map((sign, k) => <Crystal key={k} sign={sign} class={hot?.found && sign === hotSign ? 'is-glow' : ''} />)}</span>
                  <b aria-label={x.word}>{[...x.word].map((ch, k) => <span key={k}>{ch}</span>)}</b>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div key={nudge} class={`advp-door ${done ? 'is-open' : ''} ${nudge ? 'is-nudged' : ''} ${rule?.back ? 'is-back' : ''}`}>
        {places.map((i, d) => {
          const ch = model ? answer[i] : s.slots[i];
          const state = done ? 'is-gold' : model ? 'is-model' : s.kept[i] && ch ? 'is-kept' : i === next ? 'is-next' : '';
          return (
            <span key={d} class={`advp-cell ${hot?.i === i && !done ? 'is-hot' : ''}`} data-place={d}>
              <Crystal sign={door[d]} />
              <span class={`advp-slot ${ch ? 'is-filled' : ''} ${state}`} data-letter={i}>{ch && <b key={ch}>{ch}</b>}{lifted?.[i] && <i aria-hidden="true">{lifted[i]}</i>}</span>
            </span>
          );
        })}
        {done && <span class="advp-prize" aria-hidden="true">{pic}</span>}
      </div>
      <div class="advp-keys">{!done && <Keyboard t={t} waiting={p.locked} />}</div>
    </PuzzleFrame>
  );
}
