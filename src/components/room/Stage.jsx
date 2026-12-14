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
// there. No new avatar art: sitting is her figure lowered into the piece with the piece's own front cut-out drawn
// over her lower body (feet left out where they would show through); lying is her figure turned 90 degrees under the
// blanket cut-out; on a rug her legs, drawn from a second copy of her, are squashed short (pointing at us: sitting).
// A tap on the floor gets her up and walking. The seat is saved with the layout (room.seat), so a moved, flipped or
// stashed piece takes her along, turns her or stands her up.
// A soft arrow at each edge says there is more room, until the first time she pans.
// T4.2 word-spells: `spell` = { action, n } (a new n casts it): she plays the action (CSS spell-<action>), a small emote
// floats over her, and the pet joins in where it fits (lib/spells.js ACTIONS).
import { Fragment } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { AvatarImg } from '../AvatarImg.jsx';
import { avatarLayers } from '../../avatar/recipe.js';
import { EXPRESSIONS, exprFor } from '../../avatar/expr.js';
import { RoundButton } from '../RoundButton.jsx';
import { RoomIcon } from './RoomIcons.jsx';
import { MID_X, ROOM_W, SEAM, WIDE_W, clampFloorPoint, furniture, roomBg, seatAt, seatSpot, sortedItems, takenSeats } from '../../lib/room.js';
import { MOVE_PX } from './useRoom.js';
import { ACTIONS } from '../../lib/spells.js';
import { Twinkle } from '../Icon.jsx';

const BASE = import.meta.env.BASE_URL;
export const AVATAR_UNITS = 250; // her height in room units: a bed (400 wide) is bigger than she is
const PET_UNITS = 100;
const PETS = ['kitty', 'puppy', 'bunny', 'dragon'];
const FEET = 0.04; // the figure's feet are this fraction of her height above the image's bottom edge
// Points of her figure, as fractions of her box (top 0, bottom 1; the figure is drawn FEET lower than the image):
const HIPS_IMG = 0.68; // her hips in the picture
const HIPS = HIPS_IMG + FEET; // where she sits
const MIDDLE = 0.51 + FEET; // the middle of her body, which she turns about to lie down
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

export function Stage({ r, decorating, recipe, petId, spell }) {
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
  const [me, setMe] = useState(() => ({ ...(spot ? spot.stand : { x: MID_X + 380, y: 560 }), dur: 0, dir: 1, ps: 1, walking: false }));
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
    const dur = Math.min(1.8, Math.max(0.35, dist / 330));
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
    // lying down a hop would go sideways: she just giggles. Seated or standing, she hops (and stays seated).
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
    const taken = takenSeats([]); // the seats other avatars hold (none until a sister visits, T5.2)
    const d = { id: e.pointerId, sx: e.clientX, sy: e.clientY, cx: e.clientX, cy: e.clientY, started: false, last: null };
    const follow = () => {
      const a = cam.toUnits(d.cx, d.cy);
      const over = seatAt(room, a.x, a.y, taken);
      d.last = { x: a.x + off.x, y: a.y + off.y, over: over?.uid ?? null };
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
        setMe((m) => ({ ...m, ...clampFloorPoint(l.x, l.y), dur: SEAT_S, walking: false }));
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
  // side she came from, which is on screen); against an end wall it goes to her other side.
  const petBed = room.items.find((i) => i.id === 'pet-bed');
  const pet = PETS.includes(petId) ? petId : 'kitty';
  const bedF = petBed && furniture('pet-bed');
  let trail = clampFloorPoint(me.x + me.ps * 150, me.y + 4);
  if (Math.abs(trail.x - me.x) < 100) trail = clampFloorPoint(me.x - me.ps * 150, me.y + 4);
  const petPos = petBed
    ? { x: petBed.x, y: petBed.y - bedF.h * 0.1, z: petBed.z + 1 }
    : { ...trail, z: 10000 + Math.round((me.y + 4) * 10) };
  // Her pose this frame: carried (standing, over everything), seated (on the piece, between it and its front) or
  // standing where `me` says. `pivot` = the point of her box that sits on (x, y), and that she turns and scales about.
  let pose = { kind: 'stand', x: me.x, y: me.y, z: 10000 + Math.round(me.y * 10), pivot: 1, scale: 1, rot: 0, clip: 1, fold: 1, dur: me.dur };
  if (lift) pose = { ...pose, kind: 'lifted', x: lift.x, y: lift.y, z: 29000, dur: 0 };
  else if (spot) pose = { kind: spot.pose, x: spot.x, y: spot.y, z: spot.z, pivot: spot.pose === 'lie' ? MIDDLE : HIPS, scale: spot.scale, rot: spot.rot, clip: spot.clip, fold: spot.fold, dur: SEAT_S };
  // Sitting on the floor: her figure down to the hips, and a second copy of her from the hips down squashed to `fold`
  // (legs pointing at us). Its contact shadow goes under the folded feet.
  const folded = pose.fold < 1;
  const feetAt = folded ? HIPS_IMG + pose.fold * (1 - FEET - HIPS_IMG) + FEET : 1; // in her box
  const cut = folded ? HIPS_IMG : pose.clip; // her picture is drawn down to here
  const figure = { transform: `scaleX(${me.dir}) translateY(${Math.round(size * FEET)}px)`, ...(cut < 1 ? { clipPath: `inset(-30% -60% ${((1 - cut) * 100).toFixed(1)}% -60%)` } : null) };
  const seated = pose.kind === 'sit' || pose.kind === 'lie' || pose.kind === 'floor';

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
          const front = seated && spot.uid === it.uid && spot.front;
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
                <div class={`room-item room-front ${lifted}`} style={{ ...place(it.x, it.y), '--w': f.w, zIndex: spot.frontZ }} aria-hidden="true"
                  onPointerDown={decorating ? (e) => r.pickItem(e, it) : undefined}>
                  <img src={`${BASE}${front}`} alt="" draggable={false} style={imgStyle} />
                </div>
              )}
            </Fragment>
          );
        })}

        <div class={`room-pet ${petBed ? 'is-on-bed' : ''}`} style={{ ...place(petPos.x, petPos.y), '--w': PET_UNITS, '--dur': `${petBed ? 0.4 : me.dur + 0.25}s`, zIndex: petPos.z }}
          onClick={(e) => { e.stopPropagation(); setPetHop((n) => n + 1); }}>
          <img key={petHop} class={petHop ? 'pet-hop' : ''} src={`${BASE}art/pet-${pet}.webp`} alt="Your pet" draggable={false} />
        </div>

        <div class={`room-me pose-${pose.kind}`}
          style={{ ...place(pose.x, pose.y), '--dur': `${pose.dur}s`, '--av-size': `${size}px`, '--pivot': pose.pivot, zIndex: pose.z }}>
          <div class={`room-me-bob ${me.walking && !seated && !lift ? 'is-walking' : ''} ${lift || (seated && spot.uid === dragging) ? 'is-lifted' : ''}`}>
            <div class="room-me-pose" style={{ transform: `rotate(${pose.rot}deg) scale(${pose.scale})` }}>
              <div class={`${hop ? (hop % 2 ? 'me-hop-a' : 'me-hop-b') : ''} ${act ? `spell-${act.action}` : ''}`} onClick={tapMe} onPointerDown={pressMe}>
                <span class="contact-shadow" aria-hidden="true" style={folded ? { bottom: `${Math.round(size * (1 - feetAt - 0.025))}px` } : undefined} />
                {act && ACTIONS[act.action].emote && <Emote kind={ACTIONS[act.action].emote} key={act.n} />}
                <div style={figure}>
                  <AvatarImg recipe={recipe} expr={face || undefined} blink size={size} title="You" />
                </div>
                {folded && (
                  <div class="me-legs" aria-hidden="true" style={{
                    transform: `translateY(${Math.round(size * FEET)}px) scale(${me.dir}, ${pose.fold})`, transformOrigin: `50% ${HIPS_IMG * 100}%`,
                    clipPath: `inset(${(HIPS_IMG * 100 - 0.4).toFixed(1)}% -60% -10% -60%)`,
                  }}>
                    <AvatarImg recipe={recipe} size={size} title="" />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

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
