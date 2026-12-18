// The garden gates (ROUND1-SPEC T5B.2): the Muddler mixed up the words on the garden gates, and she reads and types them
// right again. Once per girl, opened by the Hub's Play instead of practice (engine/challenge.js holds every rule).
//   intro -> the normal games, one after the other -> the party -> Play.
// The party is the same, picture and words, however it went: no count of gates, stars or steps is ever shown or said, and
// nothing about a level, so the twins have nothing to compare. Leaving half way keeps the stage she reached.
import { useEffect, useMemo, useState } from 'preact/hooks';
import content from '../gen/content.json';
import stagesData from '../../content/stages.json';
import { useNav } from '../lib/nav.js';
import { profileStore } from '../lib/store.js';
import { getRecipe } from '../lib/profiles.js';
import { createSession } from '../lib/session.js';
import { createChallengeRun } from '../engine/challenge.js';
import { GAMES } from '../games/index.js';
import { PlayerContext } from '../games/GameFrame.jsx';
import { say, beep, hush, unlockAudio } from '../lib/audio.js';
import { RoundButton } from '../components/RoundButton.jsx';
import { Twinkle } from '../components/Icon.jsx';
import { useSettled } from '../lib/settled.js';
import { NEUTRAL_SCENE } from '../lib/scenes.js';
import { SceneBg } from '../components/scene/SceneBg.jsx';
import { Muddler, Unicorn } from './Placement.jsx';
import '../styles/games.css';
import '../styles/challenge.css';

export const meta = { id: 'challenge', needsProfile: true, safeForUpdate: false };

const BASE = import.meta.env.BASE_URL;
const INTRO = 'Oh no! The Muddler mixed up the words on the garden gates!';
const INTRO_2 = 'Every word you get right helps to open a gate!';
const END = 'Hooray! The garden gates are open!';
const END_2 = 'The Muddler only wanted to smell the flowers!';

export default function Challenge({ items = content.items }) {
  const nav = useNav();
  const id = nav.profileId;
  const store = useMemo(() => profileStore(id), [id]);
  const run = useMemo(() => createChallengeRun({ items, storage: store, stages: stagesData.stages, timer: nav.timer }), [id, items]);
  // the same player context as Play: her avatar, words she has mastered, the real-word list
  const session = useMemo(() => createSession({ items, storage: store, stages: stagesData.stages, timer: nav.timer }), [id, items]);
  const [phase, setPhase] = useState('intro'); // intro | play | party
  const [cur, setCur] = useState(null); // { item, n }

  useEffect(() => {
    say(`${INTRO} ${INTRO_2}`);
    return () => { hush(); run.leave(); };
  }, [run]);

  const player = useMemo(() => {
    const known = session.knownWords();
    return { recipe: getRecipe(id), isKnown: (w) => known.has(String(w).toLowerCase()), isReal: session.isReal };
  }, [session, cur?.n]);

  const onward = () => nav.replace('play'); // past the daily limit, Play (or the open timer item) opens Rest

  const advance = () => {
    const item = run.next();
    if (!item) return setPhase('party');
    if (import.meta.env.DEV) window.__playItem = item; // QA: the walk-through reads the item, never the child
    setCur((c) => ({ item, n: (c?.n ?? 0) + 1 }));
  };
  const start = () => {
    unlockAudio();
    const item = run.next();
    if (!item) return onward(); // her time is up before the first item: the challenge waits for another day
    setPhase('play');
    advance();
  };

  const Game = phase === 'play' && cur ? GAMES[cur.item.game] : null;
  return (
    <main class={`screen-fill game-play challenge-screen challenge-is-${phase} has-scene`}>
      <SceneBg scene={NEUTRAL_SCENE} badge={false} />
      {phase !== 'party' && <RoundButton class="corner-tl" icon="back" label="Back" onClick={() => nav.back()} />}
      {phase === 'intro' && (
        <>
          <div class="challenge-middle">
            <h1 class="ui-title challenge-title">The Garden Gates</h1>
            <Gates />
            <button type="button" class="big-btn" onClick={start}>Let's go!</button>
          </div>
          <Unicorn line={INTRO} />
          <Muddler giggling={false} />
        </>
      )}
      <PlayerContext.Provider value={player}>
        {Game && (
          <Game key={`${cur.item.id}:${cur.n}`} item={cur.item} onResult={(r) => run.finish(r)} hint={run.hint} onNext={advance} />
        )}
      </PlayerContext.Provider>
      {phase === 'party' && <Party onGo={onward} />}
    </main>
  );
}

const MIXED = ['p', 'e', 'o', 'n', 's', 'h'];

/** Three gates, always three: closed with mixed-up letters on them, or wide open with flowers behind. */
function Gates({ open = false }) {
  return (
    <div class={`challenge-gates ${open ? 'is-open' : ''}`} aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <span key={i} class="challenge-gate">
          <span class="challenge-flowers">
            {['🌷', '🌼', '🌸'].map((f) => <i key={f}>{f}</i>)}
          </span>
          <img src={`${BASE}art/prop-gate.webp`} alt="" width="200" height="200" draggable={false} />
          {!open && MIXED.slice(i * 2, i * 2 + 2).map((l) => <b key={l}>{l}</b>)}
        </span>
      ))}
    </div>
  );
}

function Party({ onGo }) {
  const settled = useSettled();
  useEffect(() => {
    beep();
    say(`${END} ${END_2}`);
  }, []);
  return (
    <>
      <div class="challenge-middle">
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} class="placement-confetti" style={{ '--i': i }}><Twinkle size={28 + (i % 3) * 10} /></span>
        ))}
        <h1 class="ui-title challenge-title">Hooray!</h1>
        <Gates open />
        <button type="button" class="big-btn" onClick={settled(onGo)}>Let's play!</button>
      </div>
      <Unicorn line={END} />
      <Muddler giggling={false} />
    </>
  );
}
