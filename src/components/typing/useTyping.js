// Typing inside the useGame flow (games/GameFrame.jsx): her keys fill the slots, the check key asks "is this it?", and
// the three hint steps show on the slots. Every typed game uses it:
//
//   const t = useTyping(f, item, { grow, alsoRight, onWrong, praise, afterSounds });
//   <GameFrame f={f} keys={<Keyboard t={t} />}> ... <TypeSlots f={f} t={t} /> </GameFrame>
//
//   hint 1  the right letters stay, the others lift out, every slot shows
//   hint 2  the word is sounded out while its slots light up
//   hint 3  the whole word is shown and said, then it hides and she types it (the next tries keep what is right again)
import { useEffect, useRef, useState } from 'preact/hooks';
import { sayAndWait } from '../../lib/audio.js';
import { play } from '../../lib/sfx.js';
import { useHintSteps } from '../../games/parts.jsx';
import { spansOf } from '../reading/graphemes.js';
import { soundOut } from '../reading/sounds.js';
import { canCheck, createTyping, erase, groupsOf, hasGap, isAnswer, lookAgain, nearly, press, shownWord, typedWord } from './typing.js';

export const TYPE_IT = 'Now you type it!';
export const FILL_IT = 'Fill in all the letters!';
const LIFT_MS = 420; // the wrong letters float out; styles/typing.css typing-lift
const SHOW_MS = 1600; // the model: how long the word stays, plus a moment for every letter
const SHOW_LETTER_MS = 350;

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * @param {object} f useGame's state
 * @param {object} item
 * @param {object} [o]
 * @param {boolean} [o.grow] the empty slots stay hidden until hint 1 (typing.js)
 * @param {(word: string) => string|null} [o.alsoRight] a right answer that is not item.answer: the line to say about it
 * @param {(word: string) => object} [o.onWrong] f.wrong's options for this try ({ consequence, shown })
 * @param {string} [o.praise] narrated after the praise
 * @param {(alive) => any} [o.afterSounds] more of hint 2, after the sounds
 * @param {string} [o.start] she typed almost this word already: her right letters stand in their places
 */
export function useTyping(f, item, { grow = false, alsoRight, onWrong, praise, afterSounds, start } = {}) {
  const now = useRef(null); // the truth: two keys pressed between two renders must both count
  now.current ??= start ? nearly(item.answer, start) : createTyping(item.answer, { grow });
  const [s, draw] = useState(now.current);
  const set = (next) => {
    if (next === now.current) return false;
    now.current = next;
    draw(next);
    return true;
  };
  const [lit, setLit] = useState(null); // slot numbers lit by the sound-out
  const [model, setModel] = useState(false); // hint 3: the word stands in the slots
  const modelOn = useRef(false);
  const showModel = (on) => {
    modelOn.current = on;
    setModel(on);
  };
  const [lifted, setLifted] = useState(null); // the wrong letters on their way out, by slot
  const [nudge, setNudge] = useState(0); // bumps when she checks a word with empty slots
  const busy = useRef(false); // from a check until its answer is over: no key and no second check gets in
  const tries = useRef(0);
  const live = useRef(true);
  const slotsRef = useRef(null);
  useEffect(() => () => { live.current = false; }, []);

  const words = now.current.word.split(' ');

  useHintSteps(f, {
    clear: () => { setLit(null); showModel(false); },
    sound: async (alive) => {
      let from = 0;
      for (const [k, w] of words.entries()) {
        const at = from;
        from += w.length;
        // the build's graphemes when the item has them for this very word, else the letters are split here
        const tagged = item.words?.[k]?.word?.toLowerCase() === w.toLowerCase() ? item.words[k].graphemes : undefined;
        const spans = spansOf(w, tagged);
        await soundOut(w, spans, { alive, onLight: (n) => setLit(n === null ? null : spans[n].idx.map((i) => at + i)) });
        if (!alive()) break;
      }
      setLit(null); // also when it was cut off half way
      if (alive()) await afterSounds?.(alive);
    },
    model: async (alive) => {
      showModel(true);
      await Promise.all([sayAndWait(now.current.word, { rate: 0.8 }), pause(SHOW_MS + SHOW_LETTER_MS * now.current.goal.length)]);
      if (!modelOn.current) return; // she began to type: the word hid at her first key
      showModel(false);
      if (alive()) f.speak(TYPE_IT);
    },
  });

  const key = (step) => {
    if (busy.current) return;
    if (modelOn.current) showModel(false);
    if (set(step(now.current))) play('tap');
  };

  async function check() {
    if (busy.current || !canCheck(now.current)) return;
    const word = typedWord(now.current);
    const other = isAnswer(now.current) ? null : alsoRight?.(word);
    if (other || isAnswer(now.current)) {
      busy.current = true;
      f.right('word', { el: slotsRef.current, word, praise: [other, praise].filter(Boolean).join(' ') || undefined });
      return;
    }
    // the slots are open and some are empty: she is not done yet, so this is no try
    if (hasGap(now.current)) {
      setNudge((n) => n + 1);
      f.speak(FILL_IT);
      return;
    }
    busy.current = true;
    await f.wrong(word, onWrong?.(word));
    if (!live.current) return;
    tries.current++;
    const before = now.current;
    const after = lookAgain(before, { all: tries.current === 3 });
    set(after);
    setLifted(before.slots.map((ch, i) => (ch && !after.slots[i] ? ch : '')));
    setTimeout(() => live.current && setLifted(null), LIFT_MS);
    busy.current = false;
  }

  return {
    s, lit, model, lifted, nudge, slotsRef, groups: groupsOf(s),
    word: shownWord(s),
    ready: canCheck(s),
    apostrophe: s.word.includes("'"),
    press: (ch) => key((x) => press(x, ch)),
    erase: () => key(erase),
    check,
  };
}

/**
 * Free typing (the adventure's spells): no answer waits behind the row, she types any word. Same result as useTyping, so
 * the same Keyboard and TypeSlots draw it. onWord(letters) gets what she checked and says when the row is free again: it
 * may return a promise. While it runs no key counts; then the letters float out.
 */
export function useFreeTyping(onWord, { max } = {}) {
  const now = useRef(null);
  now.current ??= createTyping('', { grow: true, max });
  const [s, draw] = useState(now.current);
  const [lifted, setLifted] = useState(null);
  const busy = useRef(false);
  const live = useRef(true);
  const slotsRef = useRef(null);
  useEffect(() => () => { live.current = false; }, []);
  const set = (next) => {
    if (next === now.current) return false;
    now.current = next;
    draw(next);
    return true;
  };
  const key = (step) => { if (!busy.current && set(step(now.current))) play('tap'); };
  async function check() {
    if (busy.current || !canCheck(now.current)) return;
    busy.current = true;
    const keep = await onWord(typedWord(now.current));
    if (!live.current) return;
    if (!keep) {
      setLifted(now.current.slots);
      set(createTyping('', { grow: true, max }));
      setTimeout(() => live.current && setLifted(null), LIFT_MS);
    }
    busy.current = false;
  }
  return {
    s, lit: null, model: false, lifted, nudge: 0, slotsRef, groups: [s.slots.length],
    word: typedWord(s), ready: canCheck(s), apostrophe: false,
    press: (ch) => key((x) => press(x, ch)),
    erase: () => key(erase),
    check,
  };
}
