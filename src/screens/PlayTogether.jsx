// Games (PLAN T5.4): word games she plays with a friend. Pick a game, pick who to play with, play a round, party.
// The friend is the Unicorn, always there. When a sister is home and free (lib/family.js; only on a tablet in the family),
// her lit face stands next to it (T5.4d): a tap asks her, calmly, with a way back; her yes starts the same round on both
// tablets (lib/live-match.js). A yes given in the room or on the phone opens this screen with the match on.
//   - the menu and the party are "home" for live play: a sister may knock or ask there. A round is not: nobody interrupts it;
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
import { family, useFamily } from '../lib/family.js';
import { joinMatch } from '../lib/live-match.js';
import { PLAY_GAMES } from '../play/index.js';
import { loadPlayData } from '../play/data.js';
import { LINES } from '../play/lines.js';
import { VIEWS } from '../components/play/views.js';
import { Match } from '../components/play/Match.jsx';
import { RoundButton } from '../components/RoundButton.jsx';
import { Asking, Doorbell, PlayInvite, SisterFace } from '../components/family/Family.jsx';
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
  const [at, setAt] = useState({ step: 'menu' }); // menu | partner { game } | ask { game, sister } | wait { game } | match { game, data, stage, n, live?, sister?, over }
  const fam = useFamily(id, at.step === 'match' && !at.over ? 'round' : 'home');
  const round = useRef(null); // the live round: lib/live-match.js, from the first deal until she leaves the party
  const sisters = fam.connected ? fam.sisters.filter((x) => x.home && x.canPlay) : [];
  const seen = useRef({}); // game id -> what its rounds used in this sitting, so the next one brings something new
  const here = useRef(true);

  useEffect(() => {
    here.current = true;
    if (store.get('learner') == null) {
      if (nav.hasScreen('placement')) return nav.replace('placement');
      learner.setStage(START_STAGE);
    }
    loadPlayData().catch(() => {}); // ahead of time; start() asks again
    if (!family.get().match) say(LINES.menu.text); // else she comes to play with her sister
    return () => {
      here.current = false;
      family.cancelAsk();
      leaveSister();
    };
  }, []);

  /** At the daily limit nothing new starts: Rest. */
  const mayStart = () => {
    if (nav.timer.canStartNewItem()) return true;
    if (nav.hasScreen('rest')) nav.reset('rest', { profileId: id });
    return false;
  };
  /** The word lists, or null (and back to the games). */
  async function load(game) {
    setAt({ step: 'wait', game });
    try {
      return await loadPlayData();
    } catch {
      if (!here.current) return null;
      say(LINES.soon.text);
      setAt({ step: 'menu' });
      return null;
    }
  }

  async function start(game) {
    if (!mayStart()) return;
    const data = await load(game);
    if (!data || !here.current) return;
    nav.timer.beginItem();
    setAt((a) => ({ step: 'match', game, data, stage: learner.getStage(), n: (a.n ?? 0) + Math.random() }));
  }

  // ---- with her sister ------------------------------------------------------------------------------------------------
  function ask(game, sister) {
    if (!mayStart()) return;
    say(LINES.sister.asking.text);
    family.ask(sister.kidId, game.id);
    setAt({ step: 'ask', game, sister });
  }
  useEffect(() => { // her ask is gone without an answer to show (a sister came to the door, the tablet was put away)
    if (at.step === 'ask' && !fam.ask && !fam.match) setAt({ step: 'partner', game: at.game });
  }, [at.step, fam.ask]);

  function leaveSister() {
    round.current?.leave();
    round.current = null;
    family.closeMatch();
  }

  /** A yes, hers or her sister's: both tablets deal, then the round opens. */
  async function join(match) {
    const game = GAMES.find((g) => g.id === match.game);
    const sister = fam.sisters.find((x) => x.kidId === match.sister);
    round.current?.leave(); // the party of the round before
    nav.timer.endItem();
    const data = await load(game);
    if (!data || !here.current || family.get().match?.id !== match.id) return void (match.wire.end(), family.closeMatch()); // or she went back
    const live = joinMatch(game, { data, stage: learner.getStage(), seed: `${Date.now()}:${Math.random()}`, seen: seen.current[game.id] ?? [], seat: match.seat, wire: match.wire });
    round.current = live;
    await live.ready;
    if (!here.current || round.current !== live) return;
    nav.timer.beginItem();
    setAt({ step: 'match', game, data, stage: learner.getStage(), n: match.id, live, sister });
  }
  useEffect(() => { if (fam.match) join(fam.match); }, [fam.match?.id]);

  const leaveRound = (then) => {
    leaveSister();
    nav.timer.endItem(); // at the limit this opens Rest, and the rest of this is never seen
    then();
  };
  const menu = () => setAt({ step: 'menu' });
  const back = () => {
    if (at.step === 'menu') return nav.back();
    if (at.step !== 'ask') return leaveSister(), menu();
    family.cancelAsk();
    return setAt({ step: 'partner', game: at.game });
  };

  if (at.step === 'match') {
    const { game, data, stage, n, live, sister } = at;
    return (
      <main class="screen-fill game-play play-screen">
        <Match
          key={n} game={game} view={VIEWS[game.id]} stage={stage} data={data} seen={seen.current[game.id] ?? []}
          recipe={getRecipe(id)} friend={FRIEND} live={live} sister={sister}
          onParty={(state) => {
            setAt((a) => ({ ...a, over: true }));
            family.closeMatch();
            seen.current[game.id] = [...(seen.current[game.id] ?? []), ...(game.used?.(state) ?? [])];
            return onRoundDone(store).sparkles;
          }}
          onAgain={(together) => leaveRound(() => (together ? ask(game, sister) : start(game)))}
          onBack={() => leaveRound(menu)}
          offer={sisters.length > 0 && sisters.map((x) => (
            <button key={x.kidId} type="button" class="play-second is-sister" aria-label={`Play with ${x.nick}`} onClick={() => leaveRound(() => ask(game, x))}>
              <SisterFace recipe={x.recipe} size={52} /><span>{x.nick}</span>
            </button>
          ))}
        />
        {at.over && <Doorbell fam={fam} />}
        {at.over && <PlayInvite fam={fam} />}
      </main>
    );
  }

  return (
    <main class="screen-fill play-screen play-lobby">
      <SceneBg scene="town" badge={false} />
      <RoundButton class="corner-tl" icon="back" label="Back" onClick={back} />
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
      {(at.step === 'partner' || (at.step === 'ask' && fam.ask && fam.ask.phase !== 'waiting')) && (
        <div class="play-partners">
          <button type="button" class="play-ribbon" onClick={() => say(at.game.title)}>{at.game.title}</button>
          {at.step === 'ask' && <Later />}
          <ul class="play-menu" role="list" aria-label="Who to play with">
            <li>
              <button type="button" class="play-partner" onClick={() => { say(LINES.partner.text); start(at.game); }}>
                <img src={`${BASE}${FRIEND.art}`} alt="" width="300" height="403" draggable={false} />
                <span class="play-partner-name">{LINES.partner.text}</span>
              </button>
            </li>
            {at.step === 'partner' && sisters.map((x) => (
              <li key={x.kidId}>
                <button type="button" class="play-partner is-sister" aria-label={`Play with ${x.nick}`} onClick={() => ask(at.game, x)}>
                  <SisterFace recipe={x.recipe} size={190} />
                  <span class="play-partner-name">{x.nick}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {at.step === 'ask' && fam.ask?.phase === 'waiting' && <Asking game={at.game} sister={at.sister} />}
      {at.step === 'wait' && <div class="play-wait"><span class="play-bubble"><Thinking size={64} /></span></div>}
      {at.step !== 'wait' && <PlayInvite fam={fam} />}
      {at.step !== 'wait' && <Doorbell fam={fam} />}
    </main>
  );
}

/** No answer, or not now: the same calm words for both, and the Unicorn is there. */
function Later() {
  useEffect(() => { say(LINES.sister.later.text); }, []);
  return <button type="button" class="play-later" onClick={() => say(LINES.sister.later.text)}>Maybe later!</button>;
}
