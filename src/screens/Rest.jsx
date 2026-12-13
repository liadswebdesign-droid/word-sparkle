// The cosy goodbye at the daily limit (PLAN T2.1, constraint 7): a sleepy unicorn, "See you tomorrow!", her avatar
// waving goodnight. No clock, no countdown, nothing sad and no guilt. The small Grown-ups button leads through the
// PIN to Parent, where extra time can be given; coming back with time left goes straight on to the Hub.
// The back button returns to the players, so her sister can still play on the same tablet.
import { useEffect } from 'preact/hooks';
import { useNav } from '../lib/nav.js';
import { getRecipe } from '../lib/profiles.js';
import { hasTimeToday } from '../lib/useDailyTimer.js';
import { say } from '../lib/audio.js';
import { AvatarImg } from '../components/AvatarImg.jsx';
import { RoundButton } from '../components/RoundButton.jsx';
import { Icon, Twinkle } from '../components/Icon.jsx';
import '../styles/rest.css';

export const meta = { id: 'rest', needsProfile: true, timed: false, safeForUpdate: true };

const BASE = import.meta.env.BASE_URL;
const LINE = 'See you tomorrow!';
const STARS = [[8, 14, 22], [22, 30, 16], [38, 10, 26], [61, 22, 18], [76, 9, 24], [90, 26, 16], [30, 60, 14], [14, 46, 14]];

export default function Rest() {
  const nav = useNav();
  const id = nav.profileId;
  const free = hasTimeToday(id);
  useEffect(() => {
    if (free) nav.reset('hub', { profileId: id });
    else say(`${LINE} Time to rest.`);
  }, []);
  if (free) return null;

  const size = Math.round(window.innerHeight * 0.42);
  return (
    <main class="screen-fill rest-screen">
      {STARS.map(([x, y, s], i) => (
        <span key={i} class="rest-star" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${i * 0.7}s` }}>
          <Twinkle size={s} />
        </span>
      ))}
      <span class="rest-moon" aria-hidden="true"><Icon name="moon" size={88} /></span>
      <RoundButton class="corner-tl" icon="back" label="Players" onClick={() => nav.reset('profiles', { profileId: null })} />

      <h1 class="ui-title rest-title">{LINE}</h1>
      <div class="rest-scene">
        <div class="rest-girl" style={{ '--av-size': `${size}px` }}>
          <AvatarImg recipe={getRecipe(id)} expr="happy" size={size} title="You" />
        </div>
        <div class="rest-unicorn">
          <span class="rest-zzz" aria-hidden="true"><i>z</i><i>z</i><i>z</i></span>
          <img src={`${BASE}art/char-unicorn.webp`} alt="Your unicorn, sleepy" width={Math.round(size * 0.745)} height={size} draggable={false} />
          <span class="rest-cushion" aria-hidden="true" />
        </div>
      </div>

      <button type="button" class="grownups-btn corner-br" onClick={() => nav.navigate('parent', { profileId: id })}>
        <Icon name="gear" size={24} />
        <span>Grown-ups</span>
      </button>
    </main>
  );
}
