// A room of a room quest (docs/escape-quests.md "Quest formats"): the room IS the screen. The room's picture is the
// story background (screens/Quest.jsx hands it to SceneBg), and this layer lies exactly over it (same cover fit,
// floor at the bottom), so the hotspots sit on the painted room at x/y % of the picture. Hotspots are painted props
// (public/art/prop-*.webp), characters (char-*) or emoji. The room remembers what happened in it (world from
// engine/quest.js worldAt): found hiding places twinkle, things she put somewhere sit on them (the hat on the cat), a
// lamp she lit keeps glowing, recipe things she used are in the bowl.
//   wrongKey: the hotspot she just tapped by mistake -> its peek pops out (the Muddler giggling, a sock, a mouse)
//   rightKey: the hotspot she got right -> a happy hop
//   target:   the hotspot the companion is modelling -> pulses
//   reveal:   { at, thing } a thing popping out of a hotspot (she found it)
//   fxAt:     { at, fx } a show cue playing on a hotspot (quest-fx-<fx>)
//   marked:   hotspot ids glowing gold (done taps of a direction)
//   placedExtra / usedExtra: what this step adds before the world catches up (the celebration moment)
import { Twinkle } from '../Icon.jsx';
import { ThingPic } from './Bag.jsx';

const BASE = import.meta.env.BASE_URL;

/** What a hotspot looks like (art or emoji), also used for recipe things in the bowl. */
export function HotspotPic({ h, class: cls = '' }) {
  return h.art
    ? <img class={`quest-hs-art ${cls}`} src={`${BASE}art/${h.art}.webp`} alt="" draggable={false} />
    : <span class={`quest-hs-pic ${cls}`} aria-hidden="true">{h.pic}</span>;
}

export function Room({
  quest, room: roomId, world, onTap, wrongKey, rightKey, target, reveal, fxAt, marked = [], placedExtra, usedExtra = [],
  bowl, locked, enter,
}) {
  const scene = quest.rooms?.[roomId];
  if (!scene) return null;
  const things = quest.things ?? {};
  const c = scene.counter;
  const used = new Set([...(world?.used ?? []).filter((k) => k.startsWith(`${roomId}/`)).map((k) => k.slice(roomId.length + 1)), ...usedExtra]);
  const inBowl = scene.hotspots.filter((h) => used.has(h.id));
  return (
    <div class={`quest-room-layer ${enter ? 'is-enter' : ''}`} data-room={roomId}>
      {c && <span class="quest-counter" style={{ left: `${c.x1}%`, width: `${c.x2 - c.x1}%`, top: `${c.y}%` }} aria-hidden="true" />}
      {scene.hotspots.map((h, i) => {
        const key = `${roomId}/${h.id}`;
        const on = [...(world?.placed?.[key] ?? []), ...(placedExtra?.[h.id] ?? [])];
        const state = wrongKey === h.id ? 'is-muddled' : rightKey === h.id ? 'is-right' : '';
        const lasting = world?.fx?.[key];
        const playing = fxAt?.at === h.id ? fxAt.fx : null;
        const gone = used.has(h.id);
        return (
          <button
            key={h.id} type="button" data-hotspot={h.id} data-choice={h.id} aria-label={h.name}
            class={`quest-hs ${h.art ? 'is-art' : ''} ${state} ${target === h.id ? 'is-target' : ''} ${marked.includes(h.id) ? 'is-marked' : ''} ${gone ? 'is-used' : ''} ${lasting ? `is-lit-${lasting}` : ''}`}
            style={{ left: `${h.x}%`, top: `${h.y}%`, '--s': h.size ?? 1, '--i': i, zIndex: Math.round(h.y) }}
            disabled={locked || gone}
            onClick={(e) => onTap?.(h, e.currentTarget)}
          >
            <span class={`quest-hs-body ${playing ? `quest-fx-${playing}` : ''}`} key={playing || 'still'}>
              <HotspotPic h={h} />
              <span class="quest-fx-layer" aria-hidden="true" />
            </span>
            {on.map((t, k) => <span key={t} class="quest-hs-on" style={{ '--k': k }} aria-hidden="true"><ThingPic thing={things[t]} /></span>)}
            {h.id === bowl && inBowl.length > 0 && (
              <span class="quest-bowl-in" aria-hidden="true">
                {inBowl.map((x, k) => <span key={x.id} class="quest-bowl-thing" style={{ '--k': k, '--n': inBowl.length }}><HotspotPic h={x} /></span>)}
              </span>
            )}
            {world?.found?.includes(key) && !lasting && <span class="quest-hs-found" aria-hidden="true"><Twinkle size={22} /></span>}
            {wrongKey === h.id && h.peek && (
              <span class="quest-peek" aria-hidden="true">
                {h.peek === 'muddler'
                  ? <img src={`${BASE}art/char-muddler.webp`} alt="" width="92" height="100" draggable={false} />
                  : <span class="quest-peek-pic">{h.peek}</span>}
              </span>
            )}
            {reveal?.at === h.id && <span class="quest-reveal" aria-hidden="true"><ThingPic thing={reveal.thing} /></span>}
          </button>
        );
      })}
    </div>
  );
}
