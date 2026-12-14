// The room stage: bedroom art, furniture, her avatar and her pet, all placed in room units (lib/room.js).
// The stage is a 16:10 box that covers the screen and sits on its bottom edge (the floor is always visible). One room
// unit = 0.1 cqw (stage is an inline-size container), so everything scales with the screen and moves by transform.
// Live mode: tap the floor and she walks there; tap her for a hop and a giggle. Decorate mode: pieces take pointer
// events (drag, tap to select) and she steps aside (no pointer events), so nothing blocks a piece.
// T4.2 word-spells: `spell` = { action, n } (a new n casts it): she plays the action (CSS spell-<action>), a small emote
// floats over her, and the pet joins in where it fits (lib/spells.js ACTIONS).
import { useEffect, useRef, useState } from 'preact/hooks';
import { AvatarImg } from '../AvatarImg.jsx';
import { RoundButton } from '../RoundButton.jsx';
import { RoomIcon } from './RoomIcons.jsx';
import { ROOM_H, ROOM_W, SEAM, clampFloorPoint, furniture, sortedItems } from '../../lib/room.js';
import { ACTIONS } from '../../lib/spells.js';
import { Twinkle } from '../Icon.jsx';

const BASE = import.meta.env.BASE_URL;
export const AVATAR_UNITS = 250; // her height in room units: a bed (400 wide) is bigger than she is
const PET_UNITS = 100;
const PETS = ['kitty', 'puppy', 'bunny', 'dragon'];
const FEET = 0.04; // the figure's feet are this fraction of her height above the image's bottom edge

// px per room unit for the avatar's pixel size (AvatarImg wants px); follows the stage as the window changes.
function useUnitPx(ref) {
  const guess = () => Math.max(window.innerWidth, window.innerHeight * 1.6) / ROOM_W;
  const [u, setU] = useState(guess);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const read = () => setU(el.getBoundingClientRect().width / ROOM_W || guess());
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
      {kind === 'note' && <><b>{'\u266A'}</b><b>{'\u266B'}</b></>}
      {kind === 'dirt' && <><i /><i /><i /></>}
      {kind === 'twinkle' && <><Twinkle size={34} /><Twinkle size={22} /></>}
    </span>
  );
}

const place = (x, y) => ({ '--x': x, '--y': y });

export function Stage({ r, decorating, recipe, petId, spell }) {
  const { room, selected, dragging, stageRef } = r;
  const u = useUnitPx(stageRef);
  const size = Math.round(AVATAR_UNITS * u);

  // Her walk: she is placed at (x, y) and eases there; `dir` is the way she faces; `walking` drives a gentle bob.
  const [me, setMe] = useState({ x: 380, y: 560, dur: 0, dir: 1, walking: false });
  const [hop, setHop] = useState(0); // counter: a new value replays the hop
  const [face, setFace] = useState(null);
  const timers = useRef({});
  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);
  const later = (key, fn, ms) => {
    clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(fn, ms);
  };

  const walkTo = (e) => {
    const rect = stageRef.current.getBoundingClientRect();
    const tx = ((e.clientX - rect.left) / rect.width) * ROOM_W;
    const ty = ((e.clientY - rect.top) / rect.height) * ROOM_H;
    if (ty < SEAM - 8) return; // the wall is not for walking on
    const p = clampFloorPoint(tx, ty);
    const dist = Math.hypot(p.x - me.x, p.y - me.y);
    if (dist < 8) return;
    const dur = Math.min(1.8, Math.max(0.35, dist / 330));
    setMe({ ...p, dur, dir: p.x >= me.x ? 1 : -1, walking: true });
    later('walk', () => setMe((m) => ({ ...m, walking: false })), dur * 1000);
  };
  const tapMe = (e) => {
    e.stopPropagation();
    setHop((n) => n + 1);
    setFace('giggle');
    later('face', () => setFace(null), 1300);
  };
  const [petHop, setPetHop] = useState(0);

  // A spell: a new `spell.n` plays the action once. run also moves her across the floor and back.
  const [act, setAct] = useState(null); // { action, n } while it plays
  useEffect(() => {
    const a = spell && ACTIONS[spell.action];
    if (!a) return;
    setAct({ action: spell.action, n: spell.n });
    setFace(a.face);
    if (a.pet) setPetHop((n) => n + 1);
    if (spell.action === 'run') {
      const from = me;
      const to = clampFloorPoint(from.x < 500 ? from.x + 300 : from.x - 300, from.y);
      setMe({ ...to, dur: 0.7, dir: to.x >= from.x ? 1 : -1, walking: true });
      later('run-back', () => setMe({ ...from, dur: 0.7, dir: to.x >= from.x ? -1 : 1, walking: true }), 800);
      later('run-end', () => setMe((m) => ({ ...m, walking: false })), 1550);
    }
    later('act', () => { setAct(null); setFace(null); }, a.ms);
  }, [spell?.n]);

  // The pet: on the pet bed when one is placed, otherwise it trots after her.
  const petBed = room.items.find((i) => i.id === 'pet-bed');
  const pet = PETS.includes(petId) ? petId : 'kitty';
  const bedF = petBed && furniture('pet-bed');
  const petPos = petBed
    ? { x: petBed.x, y: petBed.y - bedF.h * 0.1, z: petBed.z + 1 }
    : { ...clampFloorPoint(me.x + (me.x > 700 ? -150 : 150), me.y + 4), z: 10000 + Math.round((me.y + 4) * 10) };
  const meZ = 10000 + Math.round(me.y * 10);

  const sel = selected && room.items.find((i) => i.uid === selected);
  const selF = sel && furniture(sel.id);

  return (
    <div class={`room-stage ${decorating ? 'is-decorating' : ''}`} ref={stageRef}
      style={{ backgroundImage: `url(${BASE}art/room-${room.bg}.webp)` }}
      onClick={decorating ? undefined : walkTo}
      onPointerDown={decorating ? r.deselect : undefined}>
      {sortedItems(room).map((it) => {
        const f = furniture(it.id);
        return (
          <div key={it.uid}
            class={`room-item kind-${f.kind} ${it.uid === selected ? 'is-selected' : ''} ${it.uid === dragging ? 'is-lifted' : ''}`}
            style={{ ...place(it.x, it.y), '--w': f.w, '--h': f.h, zIndex: it.z }}
            role={decorating ? 'button' : undefined} aria-label={decorating ? f.label : undefined}
            onPointerDown={decorating ? (e) => r.pickItem(e, it) : undefined}>
            <img src={`${BASE}${f.src}`} alt="" draggable={false} style={{ ...(it.flip ? { transform: 'scaleX(-1)' } : null), ...(f.filter ? { filter: f.filter } : null) }} />
          </div>
        );
      })}

      <div class={`room-pet ${petBed ? 'is-on-bed' : ''}`} style={{ ...place(petPos.x, petPos.y), '--w': PET_UNITS, '--dur': `${petBed ? 0.4 : me.dur + 0.25}s`, zIndex: petPos.z }}
        onClick={(e) => { e.stopPropagation(); setPetHop((n) => n + 1); }}>
        <img key={petHop} class={petHop ? 'pet-hop' : ''} src={`${BASE}art/pet-${pet}.webp`} alt="Your pet" draggable={false} />
      </div>

      <div class="room-me" style={{ ...place(me.x, me.y), '--dur': `${me.dur}s`, '--av-size': `${size}px`, zIndex: meZ }}>
        <div class={`room-me-bob ${me.walking ? 'is-walking' : ''}`}>
          <div class={`${hop ? (hop % 2 ? 'me-hop-a' : 'me-hop-b') : ''} ${act ? `spell-${act.action}` : ''}`} onClick={tapMe}>
            <span class="contact-shadow" aria-hidden="true" />
            {act && ACTIONS[act.action].emote && <Emote kind={ACTIONS[act.action].emote} key={act.n} />}
            <div style={{ transform: `scaleX(${me.dir}) translateY(${Math.round(size * FEET)}px)` }}>
              <AvatarImg recipe={recipe} expr={face || 'happy'} size={size} title="You" />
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
  );
}
