// Her home, the hub (PLAN T2.3): a side-view bedroom she can walk around and decorate.
//   Live mode: tap the floor and she walks there; tap her or the pet for a hop. Chrome: back, sparkles, closet, phone.
//   Decorate mode: the sofa button opens a drawer of furniture (components/room/Drawer.jsx); drag pieces in and
//   around, tap one for flip / back-to-drawer, Undo, Done. The layout saves on every change (lib/room.js).
//   T2.2 Closet: the hanger button opens screen id 'closet'. T2.4 Phone: the phone button opens screen id 'phone'.
//   T4.2 Rewards: the counter reads her sparkles (lib/rewards.js); the drawer also shows pieces and rooms she could
//   still get (tick to buy); left column: garden ("words I can read") and the spell book; bottom right: map + phone.
//   Everything she owned before is free; nothing here is needed to play.
//   Play opens practice; once, for a girl who had a stage when the update came, the garden gates first (Challenge.jsx).
//   Wide room (2026-12-14): the room is three screens wide and she drags empty space to pan it (components/room/
//   camera.js, inside Stage). The buttons here are siblings of the room, so they stay fixed to the screen.
//   T5.2 live play (lib/family.js; only on a tablet in the family with this girl linked, else none of it shows): a
//   sister who is home lights up at the top (tap her face, then the door, to knock); a knock on her own door rings the
//   doorbell; a sister she let in walks her room with her (a wave button sees her out); wrapped gifts from her sister
//   wait on the floor; her room is published for a visiting sister whenever it is saved.
//   T5B.4 adventure: while its chapter is new to her, a paper plane lands under the top buttons; a tap starts it.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { useNav } from '../lib/nav.js';
import { profileStore } from '../lib/store.js';
import { getRecipe } from '../lib/profiles.js';
import { say } from '../lib/audio.js';
import content from '../gen/content.json';
import { getSparkles } from '../lib/rewards.js';
import { knownSpells } from '../lib/spells.js';
import { challengeWaiting } from '../engine/challenge.js';
import { RoundButton } from '../components/RoundButton.jsx';
import { Icon, Twinkle } from '../components/Icon.jsx';
import { RoomIcon } from '../components/room/RoomIcons.jsx';
import { RewardIcon } from '../components/rewards/RewardIcons.jsx';
import { SpellBook } from '../components/rewards/SpellBook.jsx';
import { Stage } from '../components/room/Stage.jsx';
import { Drawer } from '../components/room/Drawer.jsx';
import { useRoom } from '../components/room/useRoom.js';
import { PaperPlane, planeWaits } from '../components/room/PaperPlane.jsx';
import { GiftReveal } from '../components/rewards/GiftReveal.jsx';
import { Doorbell, Knocking, PlayInvite, SisterBadges } from '../components/family/Family.jsx';
import { family, useFamily } from '../lib/family.js';
import '../styles/hub.css';

// T2.4 phone worker: lib/messages.js exports unreadCountFor(profileId) (unreadCount needs her stage). A glob (not a
// plain import) so this still builds if the file is ever absent.
const messagesMod = Object.values(import.meta.glob('../lib/messages.js', { eager: true }))[0];
const unreadCount = (id) => {
  try { return Number(messagesMod?.unreadCountFor?.(id)) || 0; } catch { return 0; }
};

export const meta = { id: 'hub', needsProfile: true, safeForUpdate: true };

function PhoneButton({ onClick, unread = 0 }) {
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
      {unread > 0 && <span class="phone-badge" aria-label={`${unread} new`}>{unread > 9 ? '9+' : unread}</span>}
    </button>
  );
}

export default function Hub() {
  const nav = useNav();
  const id = nav.profileId;
  const [bought, setBought] = useState(0); // bumps after a purchase so the counter re-reads
  const sparkles = getSparkles(profileStore(id));
  const recipe = getRecipe(id);
  const [soon, setSoon] = useState(null); // which button said "coming soon"
  const [decorating, setDecorating] = useState(false);
  const [booking, setBooking] = useState(false); // the spell book is open
  const [spell, setSpell] = useState(null); // { action, n }: the spell she just cast
  const spells = useMemo(() => (booking ? knownSpells(profileStore(id), content.items) : []), [booking, id]);
  const r = useRoom(id);
  const fam = useFamily(id, 'home');
  const [reveal, setReveal] = useState(null); // a sister's gift being unwrapped: { kind, id }
  // her room, for a visiting sister: once on start and whenever it is saved (lib/family.js waits a moment between)
  useEffect(() => { if (fam.ready) family.publishHome(r.room); }, [r.room, fam.ready]);
  // she said yes to a word game with her sister: off to play
  useEffect(() => { if (fam.match) nav.navigate('together'); }, [fam.match?.id]);
  // her sister let her in: off to the visit
  useEffect(() => { if (fam.out?.phase === 'in') nav.navigate('visit', { host: fam.out.host }); }, [fam.out?.phase]);
  const guests = useMemo(
    () => Object.entries(fam.guests).map(([gid, p]) => ({ id: gid, ...p, nick: fam.sisters.find((x) => x.kidId === gid)?.nick })),
    [fam.guests, fam.sisters],
  );
  const openGift = (giftId) => {
    const g = fam.inbox.gifts.find((x) => x.id === giftId);
    if (!g) return;
    const res = family.openGift(g);
    setBought((n) => n + 1);
    if (!res.already) setReveal({ kind: res.kind, id: res.id });
  };

  const open = (screenId) => {
    if (nav.hasScreen(screenId)) return nav.navigate(screenId);
    setSoon(screenId);
    say('Coming soon!');
    setTimeout(() => setSoon((s) => (s === screenId ? null : s)), 2200);
  };
  const plane = useMemo(() => nav.hasScreen('adventure') && planeWaits(profileStore(id)), [id]);
  const finish = () => {
    r.deselect();
    setDecorating(false);
  };

  return (
    <main class={`screen-fill hub-screen ${decorating ? 'is-decorating' : ''}`} data-sparkles-tick={bought}>
      <Stage r={r} decorating={decorating} recipe={recipe} petId={recipe?.pet} spell={spell}
        others={guests} onPresence={family.move} gifts={decorating ? [] : fam.inbox.gifts} onGift={openGift} />
      {!decorating && !booking && <SisterBadges fam={fam} />}

      <RoundButton class="corner-tl" icon="back" label="Players" onClick={() => nav.reset('profiles', { profileId: null })} />
      <div class="corner-tr hub-top">
        <span class="sparkle-count" aria-label={`${sparkles} sparkles`}>
          <Twinkle size={36} />
          <span>{sparkles}</span>
        </span>
        {booking ? null : decorating ? (
          <>
            <RoundButton class={r.canUndo ? '' : 'is-quiet'} label="Undo" onClick={r.undo}><RoomIcon name="undo" /></RoundButton>
            <RoundButton class="room-done" label="Done" onClick={finish}><Icon name="check" size={36} /></RoundButton>
          </>
        ) : (
          <>
            <span class="soon-anchor">
              <RoundButton icon="hanger" label="Closet" onClick={() => open('closet')} />
              {soon === 'closet' && <span class="soon-bubble soon-below">Coming soon!</span>}
            </span>
            <RoundButton label="Decorate" onClick={() => setDecorating(true)}><RoomIcon name="sofa" /></RoundButton>
          </>
        )}
      </div>
      {!decorating && !booking && (
        <div class="hub-side">
          <span class="soon-anchor">
            <RoundButton class="hub-side-btn" label="Words I can read" onClick={() => open('garden')}><RewardIcon name="flower" size={36} /></RoundButton>
            {soon === 'garden' && <span class="soon-bubble soon-right">Coming soon!</span>}
          </span>
          <RoundButton class="hub-side-btn" label="Spell book" onClick={() => { setBooking(true); say('Spell book'); }}><RewardIcon name="book" size={36} /></RoundButton>
        </div>
      )}
      {!decorating && !booking && plane && <PaperPlane onOpen={() => nav.navigate('adventure')} />}
      {!decorating && !booking && nav.hasScreen('play') && (
        <button type="button" class="play-btn corner-bl" aria-label="Play" onClick={() => nav.navigate(challengeWaiting(profileStore(id)) ? 'challenge' : 'play')}>
          <Twinkle size={64} />
          <span>Play</span>
        </button>
      )}
      {decorating ? (
        <Drawer profileId={id} r={r} onBought={() => { setBought((n) => n + 1); family.ownedChanged(); }} />
      ) : booking ? (
        <SpellBook spells={spells} onCast={(sp) => { say(sp.word); setSpell((c) => ({ action: sp.action, n: (c?.n ?? 0) + 1 })); }} onClose={() => { setBooking(false); setSpell(null); }} />
      ) : (
        <div class="corner-br hub-br">
          <span class="soon-anchor">
            <button type="button" class="map-btn" aria-label="Map" onClick={() => open('map')}>
              <RewardIcon name="map" size={44} />
            </button>
            {soon === 'map' && <span class="soon-bubble soon-left">Coming soon!</span>}
          </span>
          <span class="soon-anchor">
            <PhoneButton unread={unreadCount(id) + fam.unread} onClick={() => open('phone')} />
            {soon === 'phone' && <span class="soon-bubble soon-left">Coming soon!</span>}
          </span>
        </div>
      )}
      <PlayInvite fam={fam} />
      <Doorbell fam={fam} />
      <Knocking fam={fam} />
      {reveal && <GiftReveal gift={reveal} startOpen onDone={() => setReveal(null)} />}
    </main>
  );
}
