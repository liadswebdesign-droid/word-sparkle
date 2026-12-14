// A visit to her sister's room (PLAN T5.2), opened only after her sister tapped "come in" (lib/family.js; the database
// refuses her presence there without that pass). She sees her sister's room as her sister saved it (homes), both girls
// move live (presence), and she can walk, hop, sit on a free seat and tap things. She cannot decorate: there is no
// Decorate button, no drawer, and her seat lives only here (nothing she does is saved into her sister's room or her own).
// The pet is her sister's. The house button takes her home; when her sister says bye (or her tablet goes away) she
// is taken home with a calm "time to go home".
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useNav } from '../lib/nav.js';
import { getRecipe } from '../lib/profiles.js';
import { normalizeRoom, validSeat, MID_X } from '../lib/room.js';
import { family, useFamily } from '../lib/family.js';
import { say } from '../lib/audio.js';
import { RoundButton } from '../components/RoundButton.jsx';
import { Icon } from '../components/Icon.jsx';
import { Stage } from '../components/room/Stage.jsx';
import { createCamera } from '../components/room/camera.js';
import { SisterFace } from '../components/family/Family.jsx';
import '../styles/hub.css';
import '../styles/family.css';

export const meta = { id: 'visit', needsProfile: true, safeForUpdate: true };

const START = { x: MID_X + 160, y: 590 }; // she comes in near the left of the opening view

/** The room-state shape Stage expects, over a room she may look at but not change. Her seat is hers, kept here only. */
function useVisitRoom(hostRoom) {
  const camRef = useRef(null);
  camRef.current ||= createCamera();
  const stageRef = useRef(null);
  const [seat, setSeatState] = useState(null);
  const room = useMemo(() => ({ ...hostRoom, seat: validSeat(hostRoom.items, seat) }), [hostRoom, seat]);
  const noop = () => {};
  return {
    room, selected: null, dragging: null, canUndo: false, stageRef, cam: camRef.current, panned: true, markPanned: noop,
    setSeat: (uid) => setSeatState(validSeat(hostRoom.items, uid)),
    pickItem: noop, pickTile: noop, addTile: noop, deselect: noop, flip: noop, stash: noop, undo: noop, setBg: noop,
  };
}

function VisitRoom({ hostRoom, host, fam, recipe }) {
  const r = useVisitRoom(hostRoom);
  const sister = fam.sisters.find((x) => x.kidId === host);
  const inRoom = fam.rooms[host] || {};
  const others = useMemo(
    () => Object.entries(inRoom).filter(([k]) => k !== fam.myKid).map(([id, p]) => ({ id, ...p, nick: fam.sisters.find((x) => x.kidId === id)?.nick })),
    [inRoom, fam.myKid],
  );
  return (
    <Stage r={r} decorating={false} recipe={recipe} petId={sister?.recipe?.pet} petFollows={host} others={others}
      yieldSeats onPresence={family.move} startAt={START} />
  );
}

export default function Visit({ params }) {
  const nav = useNav();
  const id = nav.profileId;
  const host = params?.host;
  const fam = useFamily(id, 'visit');
  const recipe = getRecipe(id);
  const [hostRoom, setHostRoom] = useState(null);
  const [bye, setBye] = useState(false);
  const goHome = () => nav.reset('hub', { profileId: id });

  // in: her presence in her sister's room (the pass is already there)
  const entered = useRef(false);
  useEffect(() => {
    if (!fam.ready || entered.current || !host) return;
    entered.current = true;
    family.enterVisit(host, { ...START, expr: 'happy' });
    say('Hi!');
  }, [fam.ready, host]);
  // the room as her sister saved it, live (her sister may decorate while she is here)
  useEffect(() => (fam.ready && host ? family.watchHome(host, (v) => v && setHostRoom(normalizeRoom(v))) : undefined), [fam.ready, host]);
  // her sister said bye, or went away: a calm goodbye and home
  useEffect(() => {
    if (fam.visitOver !== host && (fam.on || !fam.profileId)) return undefined;
    setBye(true);
    say('Time to go home!');
    const t = setTimeout(() => { family.leaveVisit(); goHome(); }, 1800);
    return () => clearTimeout(t);
  }, [fam.visitOver, fam.on]);

  const sister = fam.sisters.find((x) => x.kidId === host);
  return (
    <main class="screen-fill hub-screen visit-screen">
      {hostRoom ? <VisitRoom hostRoom={hostRoom} host={host} fam={fam} recipe={recipe} /> : (
        <div class="visit-wait" aria-label="Going to your sister's room"><SisterFace recipe={sister?.recipe} size={140} /></div>
      )}
      <RoundButton class="corner-tl visit-home" icon="house" label="Go home" onClick={async () => { say('Bye!'); await family.leaveVisit(); goHome(); }} />
      {sister && (
        <span class="visit-host" aria-label={`${sister.nick}'s room`}>
          <SisterFace recipe={sister.recipe} size={64} />
        </span>
      )}
      {bye && (
        <div class="family-scrim">
          <div class="family-card is-later" role="status"><Icon name="house" size={64} /><p class="family-line">Time to go home!</p></div>
        </div>
      )}
    </main>
  );
}
