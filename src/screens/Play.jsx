// Play: a practice session of mini-games (PLAN T3.5/T3.6). One item per screen, chosen by the learner from the
// content at or below her stage (lib/session.js). Back returns to the Hub. No girl's numbers are ever shown here.
//   - params { zone }: she came from that place on the map: its games and its scene, still at her own stage;
//   - no stage yet: placement (screen id 'placement') when it exists, else she starts at stage 1;
//   - before each item the daily timer is asked; at the limit, Rest opens;
//   - sparkles (lib/rewards.js): 1 when an item becomes mastered (first-try success on its 2nd day), never for taps or
//     time; the counter pops only when one is paid.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import content from '../gen/content.json';
import stagesData from '../../content/stages.json';
import { useNav } from '../lib/nav.js';
import { profileStore } from '../lib/store.js';
import { getRecipe } from '../lib/profiles.js';
import { createSession, START_STAGE } from '../lib/session.js';
import { getSparkles } from '../lib/rewards.js';
import { GAMES } from '../games/index.js';
import { PlayerContext } from '../games/GameFrame.jsx';
import { RoundButton } from '../components/RoundButton.jsx';
import { Twinkle } from '../components/Icon.jsx';
import { say } from '../lib/audio.js';
import { LevelUp, LEVEL_UP_LINE } from '../components/LevelUp.jsx';
import { sceneOfItem, sceneOfZone } from '../lib/scenes.js';
import { PLACES } from '../lib/places.js';
import { SceneBg } from '../components/scene/SceneBg.jsx';
import '../styles/games.css';

export const meta = { id: 'play', needsProfile: true, safeForUpdate: false };

const BASE = import.meta.env.BASE_URL;

export default function Play({ params, items = content.items }) {
  const nav = useNav();
  const place = PLACES.find((p) => p.zone === params?.zone) ?? null;
  const id = nav.profileId;
  const store = useMemo(() => profileStore(id), [id]);
  const s = useMemo(() => createSession({ items, storage: store, stages: stagesData.stages, timer: nav.timer, games: place?.games }), [id, items, place]);
  const [cur, setCur] = useState(null); // { item, n } | { stop }
  const [sparkles, setSparkles] = useState(() => getSparkles(store));
  const [pop, setPop] = useState(0); // bumps when a sparkle is paid, to replay the counter's small pop

  const pendingUp = useRef(null); // a level-up earned on the item in front of her: celebrated when she taps Next
  const [moment, setMoment] = useState(null); // { line } while the level-up celebration shows
  const celebrating = useRef(false); // the same, read by the handlers, so a double tap never starts the next item twice

  const advance = () => {
    if (celebrating.current) return; // a second quick tap on Next: the next item waits until the celebration is over
    if (pendingUp.current) {
      pendingUp.current = null;
      celebrating.current = true;
      s.leave();
      setMoment({ line: LEVEL_UP_LINE });
      return;
    }
    show();
  };
  const endMoment = () => {
    if (!celebrating.current) return;
    celebrating.current = false;
    setMoment(null);
    show();
  };
  const show = () => {
    s.leave();
    const n = s.next();
    if (n.stop === 'rest') {
      if (nav.hasScreen('rest')) nav.reset('rest', { profileId: id });
      setCur({ stop: 'rest' });
      return;
    }
    setCur((c) => (n.item ? { item: n.item, n: (c?.n ?? 0) + 1 } : { stop: n.stop }));
  };

  useEffect(() => {
    if (!s.isPlaced()) {
      if (nav.hasScreen('placement')) return nav.replace('placement');
      s.startAt(START_STAGE);
    }
    advance();
    return () => s.leave();
  }, [s]);

  const player = useMemo(() => {
    const known = s.knownWords();
    return { recipe: getRecipe(id), isKnown: (w) => known.has(String(w).toLowerCase()), isReal: s.isReal };
  }, [s, cur?.n]);

  const onResult = (result) => {
    const evt = s.finish(cur.item, result);
    if (evt.levelUp) pendingUp.current = evt.levelUp;
    if (evt.sparkles > 0) {
      setSparkles(getSparkles(store));
      setPop((n) => n + 1);
    }
  };

  if (import.meta.env.DEV) window.__playItem = cur?.item ?? null; // QA: the walk-through reads the item, never the child
  const Game = cur?.item ? GAMES[cur.item.game] : null;
  return (
    <main class="screen-fill game-play has-scene">
      {cur && <SceneBg scene={place ? sceneOfZone(place.zone) : sceneOfItem(cur.item)} />}
      <RoundButton class="corner-tl" icon="back" label="Back" onClick={() => { s.leave(); nav.back(); }} />
      <div class="corner-tr">
        <span key={pop} class={`game-sparkles ${pop ? 'sparkle-pop' : ''}`} aria-label={`${sparkles} sparkles`}>
          <Twinkle size={36} />
          <span>{sparkles}</span>
        </span>
      </div>
      <PlayerContext.Provider value={player}>
        {Game && !moment && (
          <Game key={`${cur.item.id}:${cur.n}`} item={cur.item} onResult={onResult} hint={s.hint} onNext={advance} />
        )}
      </PlayerContext.Provider>
      {cur?.stop === 'empty' && <Empty />}
      {moment && <LevelUp line={moment.line} onDone={endMoment} />}
    </main>
  );
}

// No playable items at her stage yet (content still coming): a calm note, never an error.
function Empty() {
  useEffect(() => say('New games are on the way!'), []);
  return (
    <div class="game-empty">
      <img src={`${BASE}art/char-unicorn.webp`} alt="" width="220" height="295" draggable={false} />
      <p class="game-bubble">New games are on the way!</p>
    </div>
  );
}
