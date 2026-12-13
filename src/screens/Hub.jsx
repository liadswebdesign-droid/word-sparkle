// Her room, the hub (frame only, PLAN T2.1). Later tasks plug in here:
//   T2.3 Home room: screens/Home.jsx may replace this screen or render inside it. The room layout
//        {bg, items:[{id, x, y, flip}]} goes in the furniture layer marked below; keep the avatar on the floor strip
//        (STYLE.md 6.1: floor = bottom 30 % of the frame) and the chrome on top.
//   T2.2 Closet: the hanger button opens screen id 'closet' as soon as screens/Closet.jsx exists.
//   T2.4 Phone: the phone button opens screen id 'phone' as soon as it exists (or swap in components/Phone.jsx).
//   T4.2 Sparkles: the counter reads profileStore(id).get('sparkles') ?? 0; rewards write that key.
import { useState } from 'preact/hooks';
import { useNav } from '../lib/nav.js';
import { profileStore } from '../lib/store.js';
import { getRecipe } from '../lib/profiles.js';
import { say } from '../lib/audio.js';
import { AvatarImg } from '../components/AvatarImg.jsx';
import { RoundButton } from '../components/RoundButton.jsx';
import { Twinkle } from '../components/Icon.jsx';
import '../styles/hub.css';

export const meta = { id: 'hub', needsProfile: true, safeForUpdate: true };

const BASE = import.meta.env.BASE_URL;
// Avatar height 40 % of the screen (320 px at 800; STYLE.md 6.1 puts her at about 300 px in a room). Her feet sit at
// 88 % of the height, on the floor strip; the hat rises at most ~10 % of `size` above the box, well inside the wall.
const avatarSize = () => Math.round(window.innerHeight * 0.4);

function PhoneButton({ onClick }) {
  // The closed phone (STYLE.md 5.4): Lilac 300 shell, plum outline, 2 x 3 tiny app squares, gold twinkle charm.
  const apps = ['var(--c-mint-300)', 'var(--c-lemon-100)', 'var(--c-sky-300)', 'var(--c-petal-200)', 'var(--c-lilac-100)', 'var(--c-peach-100)'];
  return (
    <button type="button" class="phone-btn" aria-label="Phone" onClick={onClick}>
      <svg width="72" height="104" viewBox="0 0 72 104" aria-hidden="true">
        <rect x="3" y="3" width="66" height="98" rx="20" fill="var(--c-lilac-300)" stroke="var(--c-line)" stroke-width="4" />
        <rect x="11" y="13" width="50" height="76" rx="12" fill="var(--c-cloud)" stroke="var(--c-line)" stroke-width="2.5" />
        {apps.map((c, i) => (
          <rect key={i} x={17 + (i % 2) * 21} y={21 + Math.floor(i / 2) * 21} width="17" height="17" rx="5" fill={c} stroke="var(--c-line)" stroke-width="2" />
        ))}
      </svg>
      <span class="phone-charm"><Twinkle size={26} /></span>
    </button>
  );
}

export default function Hub() {
  const nav = useNav();
  const id = nav.profileId;
  const sparkles = Number(profileStore(id).get('sparkles', 0)) || 0;
  const size = avatarSize();
  const [soon, setSoon] = useState(null); // which button said "coming soon"

  const open = (screenId) => {
    if (nav.hasScreen(screenId)) return nav.navigate(screenId);
    setSoon(screenId);
    say('Coming soon!');
    setTimeout(() => setSoon((s) => (s === screenId ? null : s)), 2200);
  };

  return (
    <main class="screen-fill hub-screen" style={{ backgroundImage: `url(${BASE}art/room-bedroom.webp)` }}>
      {/* T2.3: furniture layer goes here, under the avatar. */}
      <div class="hub-avatar" style={{ '--av-size': `${size}px` }}>
        <span class="contact-shadow" aria-hidden="true" />
        <AvatarImg recipe={getRecipe(id)} expr="happy" size={size} title="You" />
      </div>

      <RoundButton class="corner-tl" icon="back" label="Players" onClick={() => nav.reset('profiles', { profileId: null })} />
      <div class="corner-tr hub-top">
        <span class="sparkle-count" aria-label={`${sparkles} sparkles`}>
          <Twinkle size={36} />
          <span>{sparkles}</span>
        </span>
        <span class="soon-anchor">
          <RoundButton icon="hanger" label="Closet" onClick={() => open('closet')} />
          {soon === 'closet' && <span class="soon-bubble soon-below">Coming soon!</span>}
        </span>
      </div>
      <div class="corner-br">
        <span class="soon-anchor">
          <PhoneButton onClick={() => open('phone')} />
          {soon === 'phone' && <span class="soon-bubble soon-left">Coming soon!</span>}
        </span>
      </div>
    </main>
  );
}
