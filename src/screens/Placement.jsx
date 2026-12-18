// Placement, "the Muddler's test" (PLAN T3.2): the unicorn asks her to un-muddle the words the Muddler mixed up.
// engine/placement.js runs the adaptive walk; this screen only plays its probes. One try per probe and no hints:
//   right -> the word card straightens ("un-muddles") with a gold sparkle; three looks, rotated;
//   wrong -> the Muddler giggles once, the same giggle every time; then the next word. Never a "wrong", never the
//            answer, never a score or a stage, and she is never told a level was too hard.
// At the end: a celebration, learner.setStage(result.stage), the result under her profile key `placement`, then Play
// (or the Hub). resetPlacement(profileId) lets the Parent screen offer a rerun.
//   hear-pick: the voice says the word (alien words sound by sound, then blended); she taps the printed one of 3.
//   read-pick: she reads the word and taps its picture.  passage: she reads (tap a word to hear it: counted as help,
//   never marked), then two narrated picture questions.
// DEV only: ?pjump=hear|read|passage|end skips the intro and answers correctly until that kind of probe (QA shots).
import { useEffect, useRef, useState } from 'preact/hooks';
import content from '../gen/content.json';
import stagesJson from '../../content/stages.json';
import { useNav } from '../lib/nav.js';
import { profileStore } from '../lib/store.js';
import { createLearner } from '../engine/learner.js';
import { createPlacement } from '../engine/placement.js';
import { say, sayAndWait, beep, wobble, hush, unlockAudio } from '../lib/audio.js';
import { spansOf } from '../components/reading/graphemes.js';
import { soundOut } from '../components/reading/sounds.js';
import { RoundButton } from '../components/RoundButton.jsx';
import { Twinkle } from '../components/Icon.jsx';
import { NEUTRAL_SCENE } from '../lib/scenes.js';
import { SceneBg } from '../components/scene/SceneBg.jsx';
import '../styles/placement.css';

export const meta = { id: 'placement', needsProfile: true, safeForUpdate: false };

export const PLACEMENT_KEY = 'placement';
/** Forget her placement so the next visit runs the check again (Parent screen "rerun"). Her stage stays until then. */
export const resetPlacement = (profileId) => profileStore(profileId).remove(PLACEMENT_KEY);

const BASE = import.meta.env.BASE_URL;
const BANK = content.items.filter((it) => it.placement);
const INTRO = 'Oh no! The Muddler mixed up my words! Can you read them?';
const INTRO_2 = 'Some are silly alien words. Tap the one I say!';
const END = 'You un-muddled my words! Thank you!';
const GIGGLE_MS = 1200; // STYLE.md 7.4 --dur-oops
const YAY_MS = 1000;
const YAYS = ['placement-yay-burst', 'placement-yay-glow', 'placement-yay-hop'];

function prompt(p) {
  if (p.step === 'heart') return 'Which one says';
  if (/^[a-z]$/.test(p.item.text)) return 'Which letter says';
  if (p.item.game === 'read-pick') return null;
  return p.kind === 'nonsense' ? 'Alien word! Which one says' : 'Which one says';
}

/** Says the probe's target. Alien words go sound by sound, then blended (the device voice mangles many of them). */
async function sayTarget(p, alive) {
  const it = p.item;
  const lead = prompt(p);
  if (!lead) return sayAndWait('Read it. Then tap the picture!');
  await sayAndWait(lead);
  if (!alive()) return;
  if (p.kind === 'nonsense') {
    await soundOut(it.answer, spansOf(it.answer, it.graphemes), { alive, gap: 60 });
    if (!alive()) return;
  }
  await sayAndWait(it.say, { rate: 0.8 });
}

function Speaker({ size = 56 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="3"
      stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M5 12h5l7-6v20l-7-6H5z" fill="currentColor" />
      <path d="M21 11a6 6 0 0 1 0 10M24.5 7.5a11 11 0 0 1 0 17" />
    </svg>
  );
}

export default function Placement() {
  const nav = useNav();
  const id = nav.profileId;
  const [phase, setPhase] = useState('intro'); // intro | play | end
  const [probe, setProbe] = useState(null);
  const [n, setN] = useState(0); // probes shown, for keys and the rotating celebration
  const [engine] = useState(() => ({ current: null })); // state, not a ref: survives a dev hot update like probe does

  const finish = () => {
    const r = engine.current.result();
    const store = profileStore(id);
    createLearner({ storage: store, stages: stagesJson.stages }).setStage(r.stage);
    store.set(PLACEMENT_KEY, { ...r, at: Date.now() });
    nav.timer.endItem();
    setPhase('end');
  };

  const advance = () => {
    const p = engine.current.next();
    if (!p) return finish();
    if (import.meta.env.DEV) window.__placementProbe = p; // QA: the walk-through reads the probe, never the child
    setProbe(p);
    setN((k) => k + 1);
  };

  const start = () => {
    unlockAudio();
    engine.current = createPlacement({ bank: BANK });
    nav.timer.beginItem(); // the whole check is one item: Rest never cuts it off half way
    setPhase('play');
    if (import.meta.env.DEV) {
      const want = new URLSearchParams(location.search).get('pjump');
      const kind = { hear: (p) => p.item.game === 'hear-pick' && p.step === 'word', read: (p) => p.item.game === 'read-pick' && p.step === 'word', passage: (p) => p.step === 'passage' }[want];
      if (want) {
        for (let p = engine.current.next(); p && !(kind && kind(p)); p = engine.current.next()) {
          engine.current.answer(p.id, true, { tapped: 0, questionsRight: 2 });
        }
      }
    }
    advance();
  };

  useEffect(() => {
    if (import.meta.env.DEV && new URLSearchParams(location.search).get('pjump')) start(); // QA: skip the intro
    else say(`${INTRO} ${INTRO_2}`);
    return hush;
  }, []);

  const leave = () => {
    hush();
    nav.timer.endItem();
    if (nav.depth > 1) nav.back();
    else nav.reset('hub', { profileId: id });
  };
  const onward = () => {
    hush();
    // Hub first, then Play on top of it: Back from Play must reach her room (a bare reset to Play left no way out).
    nav.reset('hub', { profileId: id });
    if (nav.hasScreen('play')) nav.navigate('play');
  };

  return (
    <main class={`screen-fill placement-screen placement-is-${phase} has-scene`}>
      <SceneBg scene={NEUTRAL_SCENE} badge={false} />
      {phase !== 'end' && <RoundButton class="corner-tl" icon="back" label="Back" onClick={leave} />}
      {phase === 'intro' && <Intro onGo={start} />}
      {phase === 'play' && probe && (
        <Probe key={`${probe.id}:${n}`} p={probe} n={n} onAnswer={(correct, detail) => { engine.current.answer(probe.id, correct, detail); advance(); }} />
      )}
      {phase === 'end' && <End onGo={onward} />}
    </main>
  );
}

export function Muddler({ giggling }) {
  return (
    <div class={`placement-muddler ${giggling ? 'placement-giggling' : ''}`}>
      {giggling && <span class="placement-hee" aria-hidden="true">hee hee!</span>}
      <img src={`${BASE}art/char-muddler.webp`} alt="The Muddler" width="221" height="240" draggable={false} />
    </div>
  );
}

export function Unicorn({ line }) {
  return (
    <div class="placement-unicorn">
      {line && <p class="placement-bubble">{line}</p>}
      <img src={`${BASE}art/char-unicorn.webp`} alt="Your unicorn" width="179" height="240" draggable={false} />
    </div>
  );
}

function Intro({ onGo }) {
  return (
    <>
      <div class="placement-intro">
        <h1 class="ui-title placement-title">The Muddler's Mix-Up</h1>
        <div class="placement-jumble" aria-hidden="true">
          {['a', 's', 'm', 'b', 'e', 't'].map((l, i) => <span key={l} class={`placement-jumble-${i}`}>{l}</span>)}
        </div>
        <button type="button" class="big-btn placement-go" onClick={onGo}>Let's go!</button>
      </div>
      <Unicorn line={INTRO} />
      <Muddler giggling={false} />
    </>
  );
}

function End({ onGo }) {
  useEffect(() => {
    beep();
    say(END);
  }, []);
  return (
    <>
      <div class="placement-end">
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} class="placement-confetti" style={{ '--i': i }}><Twinkle size={28 + (i % 3) * 10} /></span>
        ))}
        <h1 class="ui-title placement-title">All un-muddled!</h1>
        <button type="button" class="big-btn placement-go" onClick={onGo}>Let's play!</button>
      </div>
      <Unicorn line={END} />
      <Muddler giggling={false} />
    </>
  );
}

/**
 * One probe. Word and heart probes: one tap, then the reaction, then onAnswer(correct). Passage: read (taps are help),
 * "I read it!", two picture questions, then onAnswer(null, { tapped, questionsRight }).
 */
function Probe({ p, n, onAnswer }) {
  const [picked, setPicked] = useState(null); // { key, ok }
  const [giggle, setGiggle] = useState(false);
  const [part, setPart] = useState(p.step === 'passage' ? 'read' : 'pick'); // passage: read -> q0 -> q1
  const [tapped, setTapped] = useState(() => new Set());
  const right = useRef(0);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true; // set here too: a dev hot update re-runs effects after their cleanup
    return () => { alive.current = false; hush(); };
  }, []);

  const isAlive = () => alive.current;
  const question = part === 'q0' ? p.questions[0] : part === 'q1' ? p.questions[1] : null;
  useEffect(() => {
    if (p.step === 'passage') {
      if (part === 'read') say('Read the story. Tap a word if you need help.');
      else if (question) sayAndWait(question.say);
    } else sayTarget(p, isAlive);
  }, [part]);

  const yay = YAYS[(n + (part === 'q1' ? 1 : 0)) % YAYS.length]; // never the same look twice in a row
  const react = (key, ok, then) => {
    if (picked) return;
    hush();
    setPicked({ key, ok });
    if (ok) beep();
    else {
      wobble();
      setGiggle(true);
    }
    setTimeout(() => alive.current && then(), ok ? YAY_MS : GIGGLE_MS);
  };

  if (p.step === 'passage') {
    const words = p.item.text.split(/\s+/);
    if (part === 'read') {
      const help = (i, w) => {
        say(w.replace(/[^A-Za-z']/g, ''));
        setTapped((s) => new Set(s).add(i));
      };
      return (
        <>
          <div class="placement-stage">
            <div class="placement-story panel">
              {words.map((w, i) => (
                <button key={i} type="button" class={`placement-word ${tapped.has(i) ? 'placement-helped' : ''}`} onClick={() => help(i, w)}>{w}</button>
              ))}
            </div>
            <button type="button" class="big-btn placement-go" onClick={() => setPart('q0')}>I read it!</button>
          </div>
          <Muddler giggling={false} />
        </>
      );
    }
    const pickPicture = (pic) => react(pic, pic === question.picture, () => {
      if (pic === question.picture) right.current++;
      if (part === 'q0') {
        setPicked(null);
        setGiggle(false);
        setPart('q1');
      } else onAnswer(null, { tapped: tapped.size, questionsRight: right.current });
    });
    return (
      <>
        <div class="placement-stage">
          <button type="button" class="placement-hear" aria-label="Hear the question again" onClick={() => sayAndWait(question.say)}>
            <Speaker size={72} />
          </button>
          <Choices options={question.options} picked={picked} yay={yay} onPick={pickPicture} emoji />
        </div>
        <Muddler giggling={giggle} />
      </>
    );
  }

  const it = p.item;
  const answerKey = it.game === 'hear-pick' ? it.answer : it.picture;
  const onPick = (key) => react(key, key === answerKey, () => onAnswer(key === answerKey));
  return (
    <>
      <div class="placement-stage">
        {it.game === 'hear-pick' ? (
          <button type="button" class="placement-hear" aria-label="Hear it again" onClick={() => { hush(); sayTarget(p, isAlive); }}>
            <Speaker size={72} />
          </button>
        ) : (
          <div class={`placement-card placement-target ${picked?.ok ? `placement-unmuddled ${yay}` : ''}`}>
            <span class="placement-read">{it.text}</span>
          </div>
        )}
        <Choices options={p.options} picked={picked} yay={yay} onPick={onPick} emoji={it.game === 'read-pick'} letter={/^[a-z]$/.test(it.text)} />
      </div>
      <Muddler giggling={giggle} />
    </>
  );
}

function Choices({ options, picked, yay, onPick, emoji = false, letter = false }) {
  return (
    <div class={`placement-choices ${emoji ? 'placement-pics' : ''}`}>
      {options.map((o, i) => {
        const mine = picked?.key === o;
        const cls = mine ? (picked.ok ? `placement-unmuddled ${yay}` : 'placement-wobble') : '';
        return (
          <button key={o} type="button" class={`placement-card placement-tilt-${i % 3} ${cls}`} disabled={!!picked}
            aria-label={emoji ? `picture ${o}` : o} onClick={() => onPick(o)}>
            <span class={emoji ? 'placement-emoji' : `placement-read ${letter ? 'placement-letter' : ''}`} aria-hidden={emoji}>{o}</span>
            {mine && picked.ok && <span class="placement-twinkles" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((k) => <Twinkle key={k} size={26} class={`placement-tw placement-tw-${k}`} />)}</span>}
          </button>
        );
      })}
    </div>
  );
}
