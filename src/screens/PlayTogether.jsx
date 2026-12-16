// Games (PLAN T5.4): word games she plays with a friend. Pick a game, pick who to play with, play a round, party.
// The friend is the Unicorn; her sister's face joins the partner step with live play (T5.4d), on the same engine.
//   - no stage yet: placement first, as in Play.jsx;
//   - the daily timer sees one item per round, party included; at the limit, Rest opens when she leaves the party;
//   - a finished round pays one sparkle, three rounds a day at most (lib/rewards.js), and nothing about a round is kept;
//   - Back in a round goes to the games. Nothing is lost and nothing is said: the round is simply gone.
// Results here never reach the learner: they do not move her stage.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import stagesData from '../../content/stages.json';
import { useNav } from '../lib/nav.js';
import { profileStore } from '../lib/store.js';
import { getRecipe } from '../lib/profiles.js';
import { createLearner } from '../engine/learner.js';
import { START_STAGE } from '../lib/session.js';
import { onRoundDone } from '../lib/rewards.js';
import { CHARACTERS } from '../lib/messages.js';
import { say } from '../lib/audio.js';
import { PLAY_GAMES } from '../play/index.js';
import { loadPlayData } from '../play/data.js';
import { LINES } from '../play/lines.js';
import { VIEWS } from '../components/play/views.js';
import { Match } from '../components/play/Match.jsx';
import { RoundButton } from '../components/RoundButton.jsx';
import { SceneBg } from '../components/scene/SceneBg.jsx';
import { Thinking } from '../components/phone/PhoneIcons.jsx';
import '../styles/together.css';
import '../styles/wordgames.css';

export const meta = { id: 'together', needsProfile: true, safeForUpdate: false };

const BASE = import.meta.env.BASE_URL;
const GAMES = PLAY_GAMES.filter((g) => VIEWS[g.id]);
const FRIEND = CHARACTERS.unicorn;

export default function PlayTogether() {
  const nav = useNav();
  const id = nav.profileId;
  const store = useMemo(() => profileStore(id), [id]);
  const learner = useMemo(() => createLearner({ storage: store, stages: stagesData.stages }), [store]);
  const [at, setAt] = useState({ step: 'menu' }); // menu | partner { game } | wait { game } | match { game, data, stage, n }
  const seen = useRef({}); // game id -> what its rounds used in this sitting, so the next one brings something new
  const here = useRef(true);

  useEffect(() => {
    here.current = true;
    if (store.get('learner') == null) {
      if (nav.hasScreen('placement')) return nav.replace('placement');
      learner.setStage(START_STAGE);
    }
    loadPlayData().catch(() => {}); // ahead of time; start() asks again
    say(LINES.menu.text);
    return () => { here.current = false; };
  }, []);

  async function start(game) {
    if (!nav.timer.canStartNewItem()) {
      if (nav.hasScreen('rest')) nav.reset('rest', { profileId: id });
      return;
    }
    setAt({ step: 'wait', game });
    let data;
    try {
      data = await loadPlayData();
    } catch {
      if (!here.current) return;
      say(LINES.soon.text);
      setAt({ step: 'menu' });
      return;
    }
    if (!here.current) return;
    nav.timer.beginItem();
    setAt((a) => ({ step: 'match', game, data, stage: learner.getStage(), n: (a.n ?? 0) + Math.random() }));
  }

  const leaveRound = (then) => {
    nav.timer.endItem(); // at the limit this opens Rest, and the rest of this is never seen
    then();
  };
  const menu = () => setAt({ step: 'menu' });

  if (at.step === 'match') {
    const { game, data, stage, n } = at;
    return (
      <main class="screen-fill game-play play-screen">
        <Match
          key={n} game={game} view={VIEWS[game.id]} stage={stage} data={data} seen={seen.current[game.id] ?? []}
          recipe={getRecipe(id)} friend={FRIEND}
          onParty={(state) => {
            seen.current[game.id] = [...(seen.current[game.id] ?? []), ...(game.used?.(state) ?? [])];
            return onRoundDone(store).sparkles;
          }}
          onAgain={() => leaveRound(() => start(game))}
          onBack={() => leaveRound(menu)}
        />
      </main>
    );
  }

  return (
    <main class="screen-fill play-screen play-lobby">
      <SceneBg scene="town" badge={false} />
      <RoundButton class="corner-tl" icon="back" label="Back" onClick={() => (at.step === 'menu' ? nav.back() : menu())} />
      {at.step === 'menu' && (
        <ul class={`play-menu is-n${GAMES.length}`} role="list" aria-label="Games">
          {GAMES.map((g) => {
            const { Art, tint } = VIEWS[g.id];
            return (
              <li key={g.id}>
                <button type="button" class="play-game" style={{ '--tint': tint }} onClick={() => { say(g.title); setAt({ step: 'partner', game: g }); }}>
                  <span class="play-game-art"><Art /></span>
                  <span class="play-game-name">{g.title}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {at.step === 'partner' && (
        <div class="play-partners">
          <button type="button" class="play-ribbon" onClick={() => say(at.game.title)}>{at.game.title}</button>
          <ul class="play-menu" role="list" aria-label="Who to play with">
            {/* her sister's lit face goes here when she is home (T5.4d) */}
            <li>
              <button type="button" class="play-partner" onClick={() => { say(LINES.partner.text); start(at.game); }}>
                <img src={`${BASE}${FRIEND.art}`} alt="" width="300" height="403" draggable={false} />
                <span class="play-partner-name">{LINES.partner.text}</span>
              </button>
            </li>
          </ul>
        </div>
      )}
      {at.step === 'wait' && <div class="play-wait"><span class="play-bubble"><Thinking size={64} /></span></div>}
    </main>
  );
}
