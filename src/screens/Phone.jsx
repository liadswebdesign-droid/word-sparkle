// The in-game phone (PLAN T2.4), opened from the Hub's phone button (screen id 'phone'). A big phone slides in over
// the dimmed room (STYLE.md 5.4); a friend stands beside it. Six apps, each a big tile that SAYS its name when tapped:
//   Messages  texts from friends, read at her stage, answered with preset buttons (components/phone/MessagesApp.jsx,
//             rules and pacing in lib/messages.js)       Quests  collections "0/10"       Map  screen 'map' if it exists
//   Closet    screen 'closet'                            Friends  her sister (live play, T5.2: components/phone/
//             FriendsApp.jsx): visit, picture messages, gifts; the old placeholder when this tablet plays alone
//   Games     screen 'together': the word games (T5.4)
// T5.2: the phone counts as "home" for live play (lib/family.js), so a knock rings here too and a visit goes on.
// No text field exists anywhere in here: she only ever taps preset buttons (PLAN constraint 10).
import { useEffect, useRef, useState } from 'preact/hooks';
import { useNav } from '../lib/nav.js';
import { profileStore } from '../lib/store.js';
import { say } from '../lib/audio.js';
import { createLearner } from '../engine/learner.js';
import stagesJson from '../../content/stages.json';
import { inbox, CHARACTERS } from '../lib/messages.js';
import { Icon, Twinkle } from '../components/Icon.jsx';
import { AppIcon, Speaker } from '../components/phone/PhoneIcons.jsx';
import { Face } from '../components/phone/Face.jsx';
import { ThreadList, Chat } from '../components/phone/MessagesApp.jsx';
import { QuestsApp } from '../components/phone/QuestsApp.jsx';
import { FriendsApp } from '../components/phone/FriendsApp.jsx';
import { Doorbell, Knocking, PlayInvite } from '../components/family/Family.jsx';
import { useFamily } from '../lib/family.js';
import '../styles/phone.css';

export const meta = { id: 'phone', needsProfile: true, safeForUpdate: true };

const BASE = import.meta.env.BASE_URL;
const APPS = [
  { id: 'messages', label: 'Messages', tint: 'var(--c-mint-300)' },
  { id: 'quests', label: 'Quests', tint: 'var(--c-lemon-100)' },
  { id: 'map', label: 'Map', tint: 'var(--c-sky-300)' },
  { id: 'closet', label: 'Closet', tint: 'var(--c-petal-200)' },
  { id: 'friends', label: 'Friends', tint: 'var(--c-lilac-200)' },
  { id: 'games', label: 'Games', tint: 'var(--c-peach-100)', screen: 'together' },
];

export default function Phone() {
  const nav = useNav();
  const profileId = nav.profileId;
  const learner = useRef(null);
  learner.current ||= createLearner({ storage: profileStore(profileId), stages: stagesJson.stages });
  // inbox() delivers today's new messages once; later calls just re-read read/reply state.
  const [msgs, setMsgs] = useState(() => inbox(profileId, learner.current.getStage()));
  const refresh = () => setMsgs(inbox(profileId, learner.current.getStage()));
  const [view, setView] = useState({ name: 'home' }); // home | messages | thread{from} | quests | friends{sub, to}
  const fam = useFamily(profileId, 'home');
  const [, bump] = useState(0); // a gift she sent changed her sparkles
  useEffect(() => { if (fam.out?.phase === 'in') nav.navigate('visit', { host: fam.out.host }); }, [fam.out?.phase]);
  useEffect(() => { if (fam.match) nav.navigate('together'); }, [fam.match?.id]); // yes to a word game with her sister
  const [soon, setSoon] = useState(null);
  const [actor, setActor] = useState(null); // 'yay' | 'oops' for the friend beside the phone
  const actorTimer = useRef(0);
  const sparkles = Number(profileStore(profileId).get('sparkles', 0)) || 0;
  const unread = msgs.filter((m) => !m.read).length;

  const react = (a) => {
    clearTimeout(actorTimer.current);
    setActor(a);
    if (a) actorTimer.current = setTimeout(() => setActor(null), a === 'oops' ? 1200 : 1400);
  };

  const openApp = (app) => {
    say(app.label);
    if (app.id === 'messages' || app.id === 'quests' || app.id === 'friends') {
      if (app.id === 'friends' && !fam.on) setTimeout(() => say('Your sister can visit soon!'), 700);
      return setView(app.id === 'friends' ? { name: 'friends', sub: 'list' } : { name: app.id });
    }
    const screen = app.screen ?? app.id;
    if (nav.hasScreen(screen)) return nav.navigate(screen);
    setSoon(app.id);
    setTimeout(() => say('Coming soon!'), 700);
    setTimeout(() => setSoon((s) => (s === app.id ? null : s)), 2400);
  };

  const back = () => {
    if (view.name === 'thread') return setView({ name: 'messages' });
    if (view.name === 'friends' && view.sub !== 'list') return setView({ name: 'friends', sub: 'list' });
    if (view.name === 'home') return nav.back();
    setView({ name: 'home' });
  };

  const title = { home: '', messages: 'Messages', thread: CHARACTERS[view.from]?.name, quests: 'Quests', friends: 'Friends' }[view.name];
  const standing = view.name === 'thread' ? view.from : 'unicorn';

  return (
    <main class="screen-fill phone-root" style={{ '--room': `url(${BASE}art/room-bedroom.webp)` }}>
      <div class={`phone-friend ${actor ? 'is-' + actor : ''}`} aria-hidden="true">
        <img key={standing} src={`${BASE}${CHARACTERS[standing].art}`} alt="" draggable={false} />
      </div>

      <section class="phone" aria-label="Phone">
        <div class="phone-screen">
          <header class="phone-top">
            <button type="button" class="round-btn phone-back" aria-label="Back" onClick={back}><Icon name="back" /></button>
            {title ? (
              <button type="button" class="phone-title" onClick={() => say(title)}>{title}</button>
            ) : <span class="phone-title-space" />}
            <span class="sparkle-pill" aria-label={`${sparkles} sparkles`}><Twinkle size={28} /><span>{sparkles}</span></span>
          </header>

          {view.name === 'home' && (
            <div class="app-grid">
              {APPS.map((app) => (
                <button key={app.id} type="button" class="app-tile-wrap" onClick={() => openApp(app)}>
                  <span class="app-tile" style={{ '--tint': app.tint }}>
                    <AppIcon name={app.id} />
                    {app.id === 'messages' && unread > 0 && <span class="count-badge corner" aria-label={`${unread} new messages`}>{unread}</span>}
                    {app.id === 'friends' && fam.unread > 0 && <span class="count-badge corner" aria-label={`${fam.unread} new messages`}>{fam.unread}</span>}
                    {soon === app.id && <span class="soon-bubble soon-above">Coming soon!</span>}
                  </span>
                  <span class="app-name">{app.label}</span>
                </button>
              ))}
            </div>
          )}

          {view.name === 'messages' && (
            <div class="phone-body">
              <ThreadList msgs={msgs} onOpen={(from) => setView({ name: 'thread', from })} />
            </div>
          )}

          {view.name === 'thread' && (
            <Chat profileId={profileId} from={view.from} msgs={msgs} learner={learner.current} onChange={refresh} onActor={react} />
          )}

          {view.name === 'quests' && (
            <div class="phone-body"><QuestsApp profileId={profileId} /></div>
          )}

          {view.name === 'friends' && fam.on && (
            <div class="phone-body">
              <FriendsApp fam={fam} profileId={profileId} stage={learner.current.getStage()} view={view}
                go={(sub, to) => setView({ name: 'friends', sub, to })} onSparkles={() => bump((n) => n + 1)} />
            </div>
          )}
          {view.name === 'friends' && !fam.on && (
            <div class="phone-body">
              <div class="friends-card">
                <span class="friends-faces"><Face from="friend-1" size={84} /><Face from="friend-2" size={84} /></span>
                <p class="friends-line">Your sister can visit soon!</p>
                <button type="button" class="speak-btn big" aria-label="Hear it" onClick={() => say('Your sister can visit soon!')}><Speaker size={34} /></button>
              </div>
            </div>
          )}
        </div>
      </section>
      <PlayInvite fam={fam} />
      <Doorbell fam={fam} />
      <Knocking fam={fam} />
    </main>
  );
}
