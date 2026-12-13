// Who is playing? Up to 4 girls on this device, each a big tile with her avatar; tap a tile to play. Adding a player
// sits behind the parent PIN (the 'add-player' screen has meta.needsParent). A girl whose time is used up today goes
// to Rest instead of the Hub. Each girl's data stays under her own profileStore(id).
import { useNav } from '../lib/nav.js';
import { AvatarImg } from '../components/AvatarImg.jsx';
import { Icon } from '../components/Icon.jsx';
import { canAddProfile, getRecipe, listProfiles } from '../lib/profiles.js';
import { hasTimeToday } from '../lib/useDailyTimer.js';
import '../styles/profiles.css';

export const meta = { id: 'profiles', safeForUpdate: true };

// Avatar height in a tile: 36% of the screen height (288 px at 800), so four tiles fit at 1024 x 768 too.
const avatarSize = () => Math.round(Math.min(window.innerHeight * 0.36, 300));

export default function Profiles() {
  const nav = useNav();
  const players = listProfiles();
  const size = avatarSize();
  const play = (id) => nav.navigate(hasTimeToday(id) ? 'hub' : 'rest', { profileId: id });

  return (
    <main class="screen-fill profiles-screen" style={{ '--av-size': `${size}px` }}>
      <button type="button" class="grownups-btn corner-tr" onClick={() => nav.navigate('parent', { profileId: null })}>
        <Icon name="gear" size={28} />
        <span>Grown-ups</span>
      </button>
      <h1 class="ui-title profiles-title">{players.length ? 'Who is playing?' : 'Hello!'}</h1>
      <ul class="profile-row" role="list">
        {players.map((p) => (
          <li key={p.id}>
            <button type="button" class="profile-tile" onClick={() => play(p.id)}>
              <span class="profile-stage">
                <span class="sparkle-pad" aria-hidden="true" />
                <AvatarImg recipe={getRecipe(p.id)} expr="happy" size={size} title="" />
              </span>
              <span class="profile-name">{p.name}</span>
            </button>
          </li>
        ))}
        {canAddProfile() && (
          <li>
            <button type="button" class="profile-tile profile-add" onClick={() => nav.navigate('add-player', { profileId: null })}>
              <span class="profile-stage">
                <span class="add-circle" aria-hidden="true"><Icon name="plus" size={56} /></span>
              </span>
              <span class="profile-name">Add a player</span>
            </button>
          </li>
        )}
      </ul>
    </main>
  );
}
