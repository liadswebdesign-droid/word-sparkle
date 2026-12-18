// A spell spot: the clue to read on top, the letter keys at the bottom, and between them the world with her in it. She
// types any word; spells.js says what it does. The steps of help (after a wrong try, or with the lamp):
//   1  pictures of three ideas, no words
//   2  she picks one: its word has slots now and is sounded out
//   3  the word is shown, hides, and she types it
// A word that almost works gives her its slots with her right letters in them. She can always go back to a word of her own.
//
//   <SpellPanel spot={spot} band words player show={silly} onDone={({ word, result }) => ...} />
//   show(word)   the world plays the silly visit of a word that is no help here; resolves when it has left
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { hush, preloadVoice, say, sayAndWait, unlockAudio } from '../lib/audio.js';
import { play } from '../lib/sfx.js';
import { STEPS } from '../games/ladder.js';
import { SpeakerIcon } from '../games/GameFrame.jsx';
import { ReadingText } from '../components/reading/ReadingText.jsx';
import { Keyboard } from '../components/typing/Keyboard.jsx';
import { TypeSlots } from '../components/typing/TypeSlots.jsx';
import { useFreeTyping, useTyping } from '../components/typing/useTyping.js';
import { Pic } from './World.jsx';
import { readyArt, thingArt } from './art.js';
import { articleOf, judge, named } from './spells.js';
import { useTarget } from './useTarget.js';

export const SO_CLOSE = 'So close!';
export const NOT_YET = 'My magic does not know that word yet. Try another one!';
export const FIZZLE = 'Hmm, the magic fizzled. Try again!';
export const IDEAS = 'Here are some ideas!';
export const PICK_ONE = 'Tap a picture, and I will help you spell it!';
const LONGEST = 16; // letters: the longest word of the book, or a shorter one with its article

export function SpellPanel({ spot, band, words, player, show, fizzle, onDone }) {
  const [mode, setMode] = useState({ kind: 'free', n: 0 }); // or { kind: 'word', word, start?, first, n }
  const [cards, setCards] = useState(false);
  const [wiggle, setWiggle] = useState(0);
  const [busy, setBusy] = useState(false); // something she typed is paying a visit: keys and cards rest
  const live = useRef(true);
  const score = useRef({ wrongs: 0, worst: 0, misses: 0 });
  const tapped = useRef(new Set());
  const ended = useRef(false);
  const clue = spot.clue[band];
  const ideas = useMemo(() => [...new Set(spot.ideas[band])].filter((w) => Object.hasOwn(words, w)), [spot, band]);

  useEffect(() => {
    live.current = true;
    say(spot.say);
    preloadVoice([SO_CLOSE, NOT_YET, FIZZLE, IDEAS, PICK_ONE, spot.done, `But ${spot.not}`]);
    readyArt(ideas.map((w) => thingArt(w, words[w]).src));
    return () => { live.current = false; hush(); };
  }, []);

  const helped = (step) => { score.current.worst = Math.max(score.current.worst, step); };
  const openCards = () => {
    helped(STEPS.LOOK);
    if (cards) setWiggle((n) => n + 1);
    setCards(true);
    say(cards ? PICK_ONE : IDEAS);
  };

  function finish(word) {
    if (ended.current) return;
    ended.current = true;
    hush();
    play('success');
    const { wrongs, worst } = score.current;
    onDone({
      word,
      result: {
        correct: worst < STEPS.MODEL, firstTry: wrongs === 0, hintsUsed: worst, typed: true,
        tappedWords: tapped.current.size, totalWords: clue.split(/\s+/).length,
      },
    });
  }

  /** What she typed freely. Resolves when the row is hers again. */
  async function cast(text) {
    const { is, word } = judge(text, spot, words, player.isReal);
    if (is === 'works') {
      finish(word);
      return true; // her word stays in its slots while the keys slide away
    }
    const s = score.current;
    if (is !== 'real') s.wrongs++; // a real word that the book does not know is no mistake of hers
    s.misses++;
    if (is === 'close') {
      helped(STEPS.LOOK);
      play('pop');
      await sayAndWait(SO_CLOSE);
      if (live.current) setMode((m) => ({ kind: 'word', word, start: text, first: 0, n: m.n + 1 }));
      return true;
    }
    setBusy(true);
    if (is === 'known') {
      hush();
      const said = (async () => {
        for (const line of [named(words[word]), words[word].oops]) if (line && live.current) await sayAndWait(line);
      })();
      await Promise.all([show(word), said]);
    } else {
      play('oops');
      fizzle?.();
      await sayAndWait(is === 'real' ? NOT_YET : FIZZLE);
    }
    if (!live.current) return true;
    setBusy(false);
    if (is === 'known') {
      helped(STEPS.LOOK);
      setCards(true);
      say(`But ${spot.not}`); // she may type over it
    } else if (is === 'none' || s.misses > 1) openCards();
    return false;
  }

  const pick = (word) => {
    if (busy || ended.current) return;
    unlockAudio();
    play('pop');
    helped(STEPS.SOUND);
    setMode((m) => ({ kind: 'word', word, first: STEPS.SOUND, n: m.n + 1 }));
  };
  const free = () => {
    if (ended.current) return;
    hush();
    play('pop');
    setCards(true);
    setMode((m) => ({ kind: 'free', n: m.n + 1 }));
  };
  const again = () => { unlockAudio(); say(spot.say); };
  const lamp = useRef(null); // the open row's own help, when it has one
  const help = () => {
    unlockAudio();
    if (busy || ended.current) return;
    play('pop');
    if (lamp.current) lamp.current();
    else openCards();
  };

  const Row = mode.kind === 'free' ? Free : Target;
  return (
    <div class="adv-spell" onPointerDown={() => unlockAudio()}>
      <section class="adv-clue" aria-label="The clue">
        <button type="button" class="round-btn adv-hear" aria-label="Hear it again" onClick={again}><SpeakerIcon /></button>
        <ReadingText text={clue} words={spot.clueWords?.[band]} size="md" onTap={(w) => tapped.current.add(String(w))} isKnown={player.isKnown} />
        <button type="button" class="round-btn adv-lamp" aria-label="Help me" onClick={help}><Lamp /></button>
      </section>
      {cards && (
        <ul key={`w${wiggle}`} class={`adv-ideas ${wiggle ? 'is-wiggling' : ''} ${busy ? 'is-waiting' : ''}`} role="list" aria-label="Ideas">
          {ideas.map((w, i) => (
            <li key={w} style={{ '--i': i }}>
              <button type="button" class={`adv-idea ${mode.word === w ? 'is-picked' : ''}`} aria-label={`Picture ${i + 1}`} data-idea={w} onClick={() => pick(w)}>
                <Pic art={thingArt(w, words[w])} size={78} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div class="adv-dock">
        <Row key={mode.n} mode={mode} words={words} busy={busy} onWord={cast} onRight={() => finish(mode.word)} onBack={free} lamp={lamp}
          onStep={helped} onWrong={() => { score.current.wrongs++; }} />
      </div>
    </div>
  );
}

/** Any word she likes. */
function Free({ busy, onWord, lamp }) {
  const t = useFreeTyping(onWord, { max: LONGEST });
  lamp.current = null;
  return (
    <>
      <div class="adv-row"><TypeSlots f={{ phase: 'play' }} t={t} /></div>
      <Keyboard t={t} waiting={busy} />
    </>
  );
}

/** One word of the book, letter by letter. */
function Target({ mode, words, lamp, onRight, onStep, onWrong, onBack }) {
  const entry = words[mode.word];
  const item = useMemo(() => ({ answer: mode.word, words: [{ word: mode.word, graphemes: entry.graphemes }] }), [mode.word]);
  const f = useTarget({ first: mode.first, onStep, onRight, speak: (line) => say(line) });
  const t = useTyping({ ...f, wrong: (...a) => { onWrong(); return f.wrong(...a); } }, item, { start: mode.start });
  lamp.current = f.help;
  return (
    <>
      <div class="adv-row">
        <button type="button" class="round-btn adv-other" aria-label="Another word" onClick={onBack}><Other /></button>
        <TypeSlots f={f} t={t} article={articleOf(entry)} />
      </div>
      <Keyboard t={t} waiting={f.locked} />
    </>
  );
}

const line = { fill: 'none', stroke: 'currentColor', 'stroke-width': '3.4', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' };
const Lamp = () => <svg width="36" height="36" viewBox="0 0 32 32" {...line}><path d="M16 3.5a8.5 8.5 0 0 0-5 15.4c1 .8 1.5 1.8 1.5 3v.6h7v-.6c0-1.2.5-2.2 1.5-3a8.5 8.5 0 0 0-5-15.4zM13 27h6" /></svg>;
const Other = () => <svg width="34" height="34" viewBox="0 0 32 32" {...line}><path d="M6 13a10.5 10.5 0 0 1 19-2M26 19a10.5 10.5 0 0 1-19 2M25.5 4.5V11H19M6.500 27.5V21H13" /></svg>;
