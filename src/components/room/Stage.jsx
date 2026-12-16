// The room stage: the room art, furniture, her avatar and her pet, all placed in room units (lib/room.js).
// The room is three screens wide (WIDE_W = 3000 units) and she sees one screen of it: .room-view is the screen-sized
// box that catches the pointer, .room-stage the whole room inside it, moved by one translate3d (camera.js). One screen
// of room is a 16:10 box that covers the screen and sits on its bottom edge (the floor is always visible); the stage is
// three of those side by side and an inline-size container, so 1 room unit = --u = 100cqw / 3000 of it and everything
// scales with the screen and moves by transform.
// Live mode: tap the floor and she walks there (the view glides along when she nears an edge); tap her for a hop and
// a giggle; drag empty space sideways to pan the room. Decorate mode: pieces take pointer events (drag, tap to select)
// and she steps aside (no pointer events), so nothing blocks a piece; empty space still pans.
// T4.10 seats: in live mode she can be picked up (press on her and move): she follows the finger, the sittable piece
// under it glows, and dropped there she sits or lies on it (lib/room.js seatSpot); dropped anywhere else she stands
// there. No new avatar art: to sit, her body draws over her own two legs, each turned out from the hip and pushed up
// under her skirt (Legs below), in front of the whole piece; in bed her head is on a pillow and the piece's own quilt
// is drawn over the rest of her.
// A tap on the floor gets her up and walking. The seat is saved with the layout (room.seat), so a moved, flipped or
// stashed piece takes her along, moves her to its other side or stands her up.
// A soft arrow at each edge says there is more room, until the first time she pans.
// T4.2 word-spells: `spell` = { action, n } (a new n casts it): she plays the action (CSS spell-<action>), a small emote
// floats over her, and the pet joins in where it fits (lib/spells.js ACTIONS).
// T5.2 live play: `others` = the sister in the same room ([{ id, x, y, expr, recipe, seat, hop, nick }], from presence),
// drawn like her: she walks (eased over the distance, the way a tap-walk eases here), hops on a new `hop`, wears her
// expression and sits on her seat. A seat someone else holds is refused (takenSeats); a guest (`yieldSeats`) gets up
// when the host takes the seat she is on at the same moment. `onPresence` hears where she is, her face, seat and hop
// counter, for the sister's tablet. `petFollows` = an other's id: the pet is that girl's (a visit shows the host's pet
// only). `gifts` = wrapped boxes from her sister on the floor ([{ id }]); a tap on one calls onGift(id).
import { Fragment } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { AvatarImg } from '../AvatarImg.jsx';
import { AVATAR_CANVAS, LEGS, avatarLayers } from '../../avatar/recipe.js';
import { EXPRESSIONS, exprFor } from '../../avatar/expr.js';
import { RoundButton } from '../RoundButton.jsx';
import { RoomIcon } from './RoomIcons.jsx';
import { MID_X, ROOM_W, SEAM, WIDE_W, clampFloorPoint, furniture, petBeside, roomBg, seatAt, seatSpot, sortedItems, takenSeats } from '../../lib/room.js';
import { GiftBox } from '../rewards/GiftReveal.jsx';
import { MOVE_PX } from './useRoom.js';
import { ACTIONS } from '../../lib/spells.js';
import { Twinkle } from '../Icon.jsx';

const BASE = import.meta.env.BASE_URL;
export const AVATAR_UNITS = 250; // her height in room units: a bed (400 wide) is bigger than she is
const PET_UNITS = 100;
const PETS = ['kitty', 'puppy', 'bunny', 'dragon'];
const FEET = 0.04; // the figure's feet are this fraction of her height above the image's bottom edge
// Points of her figure, as fractions of her box (top 0, bottom 1; the figure is drawn FEET lower than the image):
const HIPS = 0.68 + FEET; // where she sits
const NECK = 0.43 + FEET; // in bed, the quilt covers her from here down
const SEAT_S = 0.2; // seconds: the short ease onto and off a seat (no big transitions)
const HOLD_Y = 0.45; // picked up while seated, the finger holds her this far up her body (fraction of her height)

// px per room unit for the avatar's pixel size (AvatarImg wants px); follows the stage as the window changes.
function useUnitPx(ref) {
  const guess = () => Math.max(window.innerWidth, window.innerHeight * 1.6) / ROOM_W;
  const [u, setU] = useState(guess);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const read = () => setU(el.offsetWidth / WIDE_W || guess());
    read();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return u;
}

// The small thing that floats over her head while a spell plays: letters Z, a note, dirt specks or a twinkle.
function Emote({ kind }) {
  return (
    <span class={`spell-emote spell-emote-${kind}`} aria-hidden="true">
      {kind === 'zzz' && <><b>z</b><b>z</b><b>Z</b></>}
      {kind === 'note' && <><b>{'♪'}</b><b>{'♫'}</b></>}
      {kind === 'dirt' && <><i /><i /><i /></>}
      {kind === 'twinkle' && <><Twinkle size={34} /><Twinkle size={22} /></>}
    </span>
  );
}

// "There is more room this way": a soft chevron at the screen edge (decorative; dragging is the way to pan).
const Cue = ({ side }) => (
  <span class={`room-cue room-cue-${side}`} aria-hidden="true">
    <svg width="30" height="44" viewBox="0 0 30 44"><path d={side === 'l' ? 'M21 6 7 22l14 16' : 'M9 6l14 16L9 38'} fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" /></svg>
  </span>
);

const place = (x, y) => ({ '--x': x, '--y': y });

// The stage's backdrop: the wide art when it exists, else the one-screen art in the middle third and the room's own
// wall / trim / floor colours continued on both sides (lib/room.js ROOMS[].fill).
function bgStyle(id) {
  const bg = roomBg(id);
  if (bg.wide) return { backgroundImage: `url(${BASE}${bg.wide})`, backgroundSize: '100% 100%', backgroundPosition: '0 0' };
  return { backgroundImage: `url(${BASE}${bg.src}), ${bg.fill}`, backgroundSize: '33.33334% 100%, 100% 100%', backgroundPosition: '50% 0, 0 0' };
}

/** How long a walk over `dist` room units takes (s). Here and for a sister's avatar, so both tablets ease alike. */
const walkDur = (dist) => Math.min(1.8, Math.max(0.35, dist / 330));
const NO_OTHERS = [];

// The sister's avatar as presence reports it: each new position eases from the last one like a tap-walk; positions
// that stream in quickly (she is being carried) follow closely instead. dir = the way she last moved.
function useRemote(others) {
  const [drawn, setDrawn] = useState({});
  const prev = useRef({});
  const timers = useRef({});
  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);
  useEffect(() => {
    const now = Date.now();
    const next = {};
    for (const o of others) {
      const p = prev.current[o.id];
      if (!p) { next[o.id] = { x: o.x, y: o.y, dur: 0, dir: 1, walking: false, at: now, hop0: o.hop ?? 0 }; continue; }
      const dist = Math.hypot(o.x - p.x, o.y - p.y);
      if (dist < 1) { next[o.id] = p; continue; }
      const quick = now - p.at < 250;
      const dur = quick ? 0.12 : walkDur(dist);
      next[o.id] = { ...p, x: o.x, y: o.y, dur, dir: Math.abs(o.x - p.x) > 2 ? (o.x >= p.x ? 1 : -1) : p.dir, walking: !quick && !o.seat, at: now };
      clearTimeout(timers.current[o.id]);
      timers.current[o.id] = setTimeout(() => setDrawn((d) => (d[o.id] ? { ...d, [o.id]: { ...d[o.id], walking: false } } : d)), dur * 1000);
    }
    prev.current = next;
    setDrawn(next);
  }, [others]);
  return drawn;
}

// Sitting: each leg is her own standing leg, cut out of the legs picture, pushed up under her skirt and turned out
// about the hip (lib/room.js SEATS legs). Her body draws over them, so the skirt hides the joins.
const LEG_CUT = 528; // canvas px: the top of a leg's picture, right at the crotch
const HIP = { x: 40, y: 530 }; // canvas px: a hip joint, x from the gap between the legs
const share = (px, of) => `${((100 * px) / of).toFixed(2)}%`;
function Legs({ recipe, size, up, turn }) {
  const { width: w, height: h } = AVATAR_CANVAS;
  return [-1, 1].map((side) => {
    const half = side < 0 ? `${share(w - LEGS.mid, w)} 0 -50%` : `-50% 0 ${share(LEGS.mid, w)}`; // her left or right half
    return (
      // the outer box keeps a turned leg on its own side, so the thighs meet in the middle instead of crossing
      <div class="me-leg" key={side} aria-hidden="true" style={{ clipPath: `inset(0 ${half})` }}>
        <div class="me-leg" style={{
          clipPath: `inset(${share(LEG_CUT, h)} ${half})`,
          transformOrigin: `${share(LEGS.mid + side * HIP.x, w)} ${share(HIP.y, h)}`,
          transform: `rotate(${-side * turn}deg) translateY(-${share(up, h)})`,
        }}>
          <AvatarImg recipe={recipe} part="legs" size={size} title="" />
        </div>
      </div>
    );
  });
}

/**
 * One avatar in the room: hers or her sister's. pose = { kind, x, y, z, pivot, scale, legs, dur }; dir = the
 * way she faces; hop = a counter (a new odd/even value replays the hop); act = a spell playing.
 */
function Figure({ recipe, face, size, pose, dir, walking, lifted, hop, act, onClick, onPointerDown, title, other }) {
  const seated = pose.kind === 'sit' || pose.kind === 'lie' || pose.kind === 'floor';
  return (
    <div class={`room-me pose-${pose.kind} ${other ? 'room-other' : ''}`}
      style={{ ...place(pose.x, pose.y), '--dur': `${pose.dur}s`, '--av-size': `${size}px`, '--pivot': pose.pivot, zIndex: pose.z }}>
      <div class={`room-me-bob ${walking && !seated && !lifted ? 'is-walking' : ''} ${lifted ? 'is-lifted' : ''}`}>
        <div class="room-me-pose" style={{ transform: `scale(${pose.scale})` }}>
          <div class={`${hop ? (hop % 2 ? 'me-hop-a' : 'me-hop-b') : ''} ${act ? `spell-${act.action}` : ''}`} onClick={onClick} onPointerDown={onPointerDown}>
            <span class="contact-shadow" aria-hidden="true" />
            {act && ACTIONS[act.action].emote && <Emote kind={ACTIONS[act.action].emote} key={act.n} />}
            <div class="me-figure" style={{ transform: `scaleX(${dir}) translateY(${Math.round(size * FEET)}px)` }}>
              {pose.legs && <Legs recipe={recipe} size={size} {...pose.legs} />}
              <AvatarImg recipe={recipe} expr={face || undefined} blink part={pose.legs ? 'body' : undefined} size={size} title={title} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Her pose on a seat (spot = lib/room.js seatSpot). */
const seatPose = (spot) => ({ kind: spot.pose, x: spot.x, y: spot.y, z: spot.z, pivot: spot.pose === 'lie' ? NECK : HIPS, scale: spot.scale, legs: spot.legs, dur: SEAT_S });

export function Stage({ r, decorating, recipe, petId, spell, others = NO_OTHERS, onPresence, yieldSeats = false, petFollows = null, gifts = NO_OTHERS, onGift, startAt = null }) {
  const { room, selected, dragging, stageRef, cam } = r;
  const viewRef = useRef(null);
  const u = useUnitPx(stageRef);
  const size = Math.round(AVATAR_UNITS * u);
  cam.onPan = r.markPanned;

  // The camera owns the stage's transform; attach before the first paint so the room opens on the middle third.
  useLayoutEffect(() => {
    const view = viewRef.current;
    cam.attach(view, stageRef.current);
    const wheel = (e) => cam.wheel(e);
    view.addEventListener('wheel', wheel, { passive: true });
    // a keyboard (laptop): arrow keys pan half a screen
    const key = (e) => {
      if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      if (e.target?.closest?.('input, textarea, select, [role="dialog"], .room-drawer, .spell-book')) return;
      cam.glideBy((e.key === 'ArrowLeft' ? -0.5 : 0.5) * cam.visible());
    };
    window.addEventListener('keydown', key);
    return () => {
      view.removeEventListener('wheel', wheel);
      window.removeEventListener('keydown', key);
      cam.detach();
    };
  }, []);

  // Her walk: she is placed at (x, y) and eases there; `dir` is the way she faces; `walking` drives a gentle bob;
  // `ps` is the side her pet is on (+1 right, -1 left): it starts on her right and trails behind her once she walks.
  // While she is seated, (x, y) is where she will stand when she gets up (seatSpot().stand), kept in step below.
  const seatItem = room.seat ? room.items.find((i) => i.uid === room.seat) : null;
  const spot = seatSpot(seatItem);
  const [me, setMe] = useState(() => ({ ...(spot ? spot.stand : startAt || { x: MID_X + 380, y: 560 }), dur: 0, dir: 1, ps: 1, walking: false }));
  useEffect(() => {
    if (spot) setMe((m) => ({ ...m, ...spot.stand, dur: 0, walking: false }));
  }, [spot?.stand.x, spot?.stand.y]);
  const [lift, setLift] = useState(null); // { x, y, over } while she is carried: her feet point, the seat glowing
  const [hop, setHop] = useState(0); // counter: a new value replays the hop
  const [face, setFace] = useState(null);
  const timers = useRef({});
  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);
  const later = (key, fn, ms) => {
    clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(fn, ms);
  };
  // Her face over time: [[expression | null, ms], ...] on one timer chain; null = back to the recipe's own face (the
  // saved recipe is never touched). A new sequence replaces the one playing.
  const faces = (seq) => {
    const [[f, ms], ...rest] = seq;
    setFace(f);
    if (rest.length) later('face', () => faces(rest), ms);
    else later('face', () => setFace(null), ms);
  };
  // Decode every expression's face layer (and the eyelid) once, so a swap never paints a blank frame. They are small.
  useEffect(() => {
    const seen = new Set();
    const imgs = [];
    for (const e of EXPRESSIONS) {
      for (const l of avatarLayers(recipe, e, { blink: true })) {
        if (l.kind !== 'face' && l.kind !== 'blink') continue;
        if (seen.has(l.file)) continue;
        seen.add(l.file);
        const im = new Image();
        im.src = BASE + l.file;
        im.decode?.().catch(() => {});
        imgs.push(im); // held until unmount/recipe change so the decoded copy stays in the cache
      }
    }
    return () => { imgs.length = 0; };
  }, [recipe]);

  const walkTo = (e) => {
    const t = cam.toUnits(e.clientX, e.clientY);
    if (t.y < SEAM - 8) return; // the wall is not for walking on
    if (room.seat) r.setSeat(null); // she gets up first
    const p = clampFloorPoint(t.x, t.y);
    const dist = Math.hypot(p.x - me.x, p.y - me.y);
    if (dist < 8) return;
    const dur = walkDur(dist);
    const dir = p.x >= me.x ? 1 : -1;
    setMe({ ...p, dur, dir, ps: -dir, walking: true });
    cam.follow(p.x, dur * 1000);
    later('walk', () => setMe((m) => ({ ...m, walking: false })), dur * 1000);
    // wow for a moment, happy while she walks, a wink on arrival, then her own face again
    const ms = dur * 1000;
    faces(ms > 500
      ? [[exprFor('walk-start'), 500], [exprFor('walk'), ms - 500], [exprFor('arrive'), 1200]]
      : [[exprFor('walk-start'), ms], [exprFor('arrive'), 1200]]);
  };
  const tapMe = (e) => {
    e.stopPropagation();
    // in bed a hop would pull her out from under the quilt: she just giggles. Seated or standing, she hops (and stays seated).
    if (spot?.pose === 'lie') faces([[exprFor('yay'), 1300]]);
    else {
      setHop((n) => n + 1);
      faces([[exprFor('yay'), 1300]]);
    }
  };

  // Picking her up (live mode). A press on her that moves more than a tap lifts her: she follows the finger in room
  // units (so she stays under it while the room scrolls at the edge, as a dragged piece does) and the free seat under
  // the finger glows. A press that does not move is a tap (the click hops her); it never pans the room.
  const carry = useRef(null);
  useEffect(() => () => carry.current?.stop(), []);
  const pressMe = (e) => {
    if (decorating || e.button > 0 || !e.isPrimary || carry.current) return;
    e.stopPropagation(); // hers, not the camera's
    const s0 = cam.toUnits(e.clientX, e.clientY);
    // standing, the finger keeps the grip it took; seated, she comes up standing with the finger on her middle
    const off = spot ? { x: 0, y: AVATAR_UNITS * (1 - HOLD_Y) } : { x: me.x - s0.x, y: me.y - s0.y };
    const taken = takenRef.current; // the seats other avatars hold (a visiting sister's, T5.2), read as she moves
    const d = { id: e.pointerId, sx: e.clientX, sy: e.clientY, cx: e.clientX, cy: e.clientY, started: false, last: null };
    const follow = () => {
      const a = cam.toUnits(d.cx, d.cy);
      const over = seatAt(room, a.x, a.y, taken);
      // over a seat her sister sits on: she will land beside it, not inside her sister (T5.2)
      const held = !over && taken.size ? seatAt(room, a.x, a.y) : null;
      d.last = { x: a.x + off.x, y: a.y + off.y, over: over?.uid ?? null, held };
      setLift(d.last);
    };
    const move = (ev) => {
      if (ev.pointerId !== d.id) return;
      if (!d.started) {
        if (Math.hypot(ev.clientX - d.sx, ev.clientY - d.sy) < MOVE_PX) return;
        d.started = true;
        faces([[exprFor('walk-start'), 600], [exprFor('walk'), 60000]]);
      }
      d.cx = ev.clientX;
      d.cy = ev.clientY;
      follow();
      cam.edge(ev.clientX, follow);
    };
    const up = (ev) => {
      if (ev.pointerId !== d.id) return;
      d.stop();
      if (!d.started) return;
      cam.eatNext(); // the click where she lands is not a tap on the floor
      const l = d.last;
      setLift(null);
      if (ev.type === 'pointercancel' || !l) { setFace(null); return; }
      if (l.over) r.setSeat(l.over);
      else {
        r.setSeat(null);
        const w = l.held ? furniture(l.held.id).w / 2 + AVATAR_UNITS * 0.3 : 0;
        const at = l.held ? { x: l.held.x + (l.x >= l.held.x ? w : -w), y: l.held.y + 20 } : l;
        setMe((m) => ({ ...m, ...clampFloorPoint(at.x, at.y), dur: SEAT_S, walking: false }));
      }
      faces([[exprFor('arrive'), 1200]]);
    };
    d.stop = () => {
      cam.edgeStop();
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      carry.current = null;
    };
    carry.current = d;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  const [petHop, setPetHop] = useState(0);

  // T5.2: the seats the others hold (her sister's): never hers to take; a guest gets up if the host sits on hers.
  const taken = takenSeats(others);
  const takenKey = [...taken].sort().join(',');
  const takenRef = useRef(taken);
  takenRef.current = taken;
  useEffect(() => {
    if (yieldSeats && room.seat && taken.has(room.seat)) r.setSeat(null);
  }, [takenKey, room.seat]);
  const remote = useRemote(others);
  // T5.2: where she is, her face, her seat and her hop counter, for the sister's tablet (lib/family.js throttles).
  useEffect(() => {
    if (!onPresence) return;
    const at = lift ? clampFloorPoint(lift.x, lift.y) : me;
    onPresence({ x: at.x, y: at.y, seat: lift ? null : room.seat ?? null, expr: face || recipe?.face || 'happy', hop });
  }, [me.x, me.y, lift?.x, lift?.y, room.seat, face, hop]);

  // A spell: a new `spell.n` plays the action once. run also moves her across the floor (towards the middle of the
  // screen, so she stays in view) and back.
  const [act, setAct] = useState(null); // { action, n } while it plays
  useEffect(() => {
    const a = spell && ACTIONS[spell.action];
    if (!a) return;
    setAct({ action: spell.action, n: spell.n });
    faces([[exprFor('spell'), 1500]]);
    if (a.pet) setPetHop((n) => n + 1);
    if (spell.action === 'run') {
      if (room.seat) r.setSeat(null); // she gets up to run (from her standing spot)
      const from = me;
      const to = clampFloorPoint(from.x < cam.centre() ? from.x + 300 : from.x - 300, from.y);
      setMe({ ...from, ...to, dur: 0.7, dir: to.x >= from.x ? 1 : -1, walking: true });
      cam.follow(to.x, 700);
      later('run-back', () => setMe({ ...from, dur: 0.7, dir: to.x >= from.x ? -1 : 1, walking: true }), 800);
      later('run-end', () => setMe((m) => ({ ...m, walking: false })), 1550);
    }
    later('act', () => setAct(null), a.ms);
  }, [spell?.n]);

  // The pet: on the pet bed when one is placed, otherwise it trots along at her side (behind her once she walks, the
  // side she came from, which is on screen); against an end wall it goes to her other side. While she sits or lies it
  // waits beside the piece (petBeside), clear of her feet.
  // On a visit the pet is the host's and trots along at the host's side (petFollows); with no host in view it waits.
  const petBed = room.items.find((i) => i.id === 'pet-bed');
  const pet = PETS.includes(petId) ? petId : 'kitty';
  const bedF = petBed && furniture('pet-bed');
  const owner = petFollows ? (remote[petFollows] ? { ...remote[petFollows], ps: -remote[petFollows].dir } : null) : me;
  let trail = owner && clampFloorPoint(owner.x + owner.ps * 150, owner.y + 4);
  if (owner && Math.abs(trail.x - owner.x) < 100) trail = clampFloorPoint(owner.x - owner.ps * 150, owner.y + 4);
  const ownerSeat = petFollows ? others.find((o) => o.id === petFollows)?.seat : room.seat;
  const ownerItem = ownerSeat && room.items.find((i) => i.uid === ownerSeat && furniture(i.id)?.seat);
  if (owner && ownerItem) {
    const held = [room.seat, ...others.map((o) => o.seat)].filter((uid) => uid && uid !== ownerSeat);
    trail = petBeside(ownerItem, owner.ps, held.map((uid) => seatSpot(room.items.find((i) => i.uid === uid))?.x).filter(Number.isFinite));
  }
  const petPos = petBed
    ? { x: petBed.x, y: petBed.y - bedF.h * 0.1, z: petBed.z + 1 }
    : owner ? { ...trail, z: 10000 + Math.round(trail.y * 10) } : null;
  // Her pose this frame: carried (standing, over everything), seated (on the piece, between it and its front) or
  // standing where `me` says. `pivot` = the point of her box that sits on (x, y), and that she scales about.
  let pose = { kind: 'stand', x: me.x, y: me.y, z: 10000 + Math.round(me.y * 10), pivot: 1, scale: 1, legs: null, dur: me.dur };
  if (lift) pose = { ...pose, kind: 'lifted', x: lift.x, y: lift.y, z: 29000, dur: 0 };
  else if (spot) pose = seatPose(spot);
  const seated = pose.kind === 'sit' || pose.kind === 'lie' || pose.kind === 'floor';
  // The others: seated on their seat (a piece of this room), else standing where presence says, easing there.
  const otherFigs = others.map((o) => {
    const d = remote[o.id] || { x: o.x, y: o.y, dur: 0, dir: 1, walking: false, hop0: o.hop ?? 0 };
    const oSpot = o.seat ? seatSpot(room.items.find((i) => i.uid === o.seat)) : null;
    const p = oSpot ? seatPose(oSpot) : { kind: 'stand', x: d.x, y: d.y, z: 10000 + Math.round(d.y * 10), pivot: 1, scale: 1, legs: null, dur: d.dur };
    return { o, d, pose: p, spot: oSpot, hop: (o.hop ?? 0) !== d.hop0 ? o.hop : 0 };
  });
  // the front cut-out of a piece goes over whoever sits on it
  const fronts = new Map();
  if (seated && spot.front) fronts.set(spot.uid, spot);
  for (const f of otherFigs) if (f.spot?.front && !fronts.has(f.spot.uid)) fronts.set(f.spot.uid, f.spot);

  const sel = selected && room.items.find((i) => i.uid === selected);
  const selF = sel && furniture(sel.id);

  // a tap on empty space: walk there (live) or put the selection down (decorate); a click that ends a pan is eaten
  const tapRoom = decorating ? (e) => { if (!e.target.closest('.room-item, .item-ctrl')) r.deselect(); } : walkTo;

  return (
    <div class={`room-view ${decorating ? 'is-decorating' : ''}`} ref={viewRef}
      onPointerDownCapture={(e) => cam.press(e)} onPointerDown={(e) => cam.down(e)}
      onClickCapture={(e) => { if (cam.eatClick(e)) { e.stopPropagation(); e.preventDefault(); } }}>
      <div class={`room-stage ${decorating ? 'is-decorating' : ''}`} ref={stageRef} style={bgStyle(room.bg)} onClick={tapRoom}>
        {sortedItems(room).map((it) => {
          const f = furniture(it.id);
          const imgStyle = { ...(it.flip ? { transform: 'scaleX(-1)' } : null), ...(f.filter ? { filter: f.filter } : null) };
          const lifted = it.uid === dragging ? 'is-lifted' : '';
          // the piece's front cut-out goes over her while she is on it: same box, flip and recolour, so it lies 1:1
          const fs = fronts.get(it.uid);
          const front = fs?.front;
          return (
            <Fragment key={it.uid}>
              <div
                class={`room-item kind-${f.kind} ${it.uid === selected ? 'is-selected' : ''} ${lifted} ${lift?.over === it.uid ? 'is-seat-target' : ''}`}
                style={{ ...place(it.x, it.y), '--w': f.w, '--h': f.h, zIndex: it.z }}
                role={decorating ? 'button' : undefined} aria-label={decorating ? f.label : undefined}
                onPointerDown={decorating ? (e) => r.pickItem(e, it) : undefined}>
                <img src={`${BASE}${f.src}`} alt="" draggable={false} style={imgStyle} />
              </div>
              {front && (
                <div class={`room-item room-front ${lifted}`} style={{ ...place(it.x, it.y), '--w': f.w, zIndex: fs.frontZ }} aria-hidden="true"
                  onPointerDown={decorating ? (e) => r.pickItem(e, it) : undefined}>
                  <img src={`${BASE}${front}`} alt="" draggable={false} style={imgStyle} />
                </div>
              )}
            </Fragment>
          );
        })}

        {petPos && (
          <div class={`room-pet ${petBed ? 'is-on-bed' : ''}`} style={{ ...place(petPos.x, petPos.y), '--w': PET_UNITS, '--dur': `${petBed ? 0.4 : owner.dur + 0.25}s`, zIndex: petPos.z }}
            onClick={(e) => { e.stopPropagation(); setPetHop((n) => n + 1); }}>
            <img key={petHop} class={petHop ? 'pet-hop' : ''} src={`${BASE}art/pet-${pet}.webp`} alt={petFollows ? 'The pet' : 'Your pet'} draggable={false} />
          </div>
        )}

        {gifts.map((g, i) => (
          <button key={g.id} type="button" class="room-gift" aria-label="A gift from your sister"
            style={{ ...place(MID_X + 260 + (i % 4) * 150, 600 - Math.floor(i / 4) * 12), zIndex: 16000 + i }}
            onClick={(e) => { e.stopPropagation(); onGift?.(g.id); }} onPointerDown={(e) => e.stopPropagation()}>
            <GiftBox />
          </button>
        ))}

        <Figure recipe={recipe} face={face} size={size} pose={pose} dir={me.dir} walking={me.walking} hop={hop} act={act}
          lifted={!!lift || (seated && spot.uid === dragging)} onClick={tapMe} onPointerDown={pressMe} title="You" />
        {otherFigs.map(({ o, d, pose: p, hop: h }) => (
          <Figure key={o.id} other recipe={o.recipe} face={o.expr} size={size} pose={p} dir={d.dir} walking={d.walking} hop={h}
            onClick={(e) => e.stopPropagation()} title={o.nick || 'Your sister'} />
        ))}

        {decorating && sel && !dragging && (
          <div class="item-ctrl" style={{ ...place(sel.x, Math.max(sel.y - selF.h - 6, 74)), zIndex: 30000 }} onPointerDown={(e) => e.stopPropagation()}>
            <RoundButton label="Flip" onClick={r.flip}><RoomIcon name="flip" /></RoundButton>
            <RoundButton label="Put back in the drawer" onClick={r.stash}><RoomIcon name="tray" /></RoundButton>
          </div>
        )}
      </div>
      {!r.panned && <><Cue side="l" /><Cue side="r" /></>}
    </div>
  );
}
