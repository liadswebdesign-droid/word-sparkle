// Her bag in a room quest: the things she has found (engine/quest.js worldAt -> bag). A tap says the thing's name
// (narrated, never read); in a use-item step a thing is dragged out of it (or tapped, then the spot tapped).
import { say } from '../../lib/audio.js';

const BASE = import.meta.env.BASE_URL;

/** A thing's picture: its painted art (public/art/<art>.webp) when it has one, else its emoji. */
export function ThingPic({ thing, class: cls = '' }) {
  if (!thing) return null;
  return thing.art
    ? <img class={`quest-thing-art ${cls}`} src={`${BASE}art/${thing.art}.webp`} alt="" draggable={false} />
    : <span class={`quest-thing-pic ${cls}`} aria-hidden="true">{thing.pic}</span>;
}

export function Bag({ quest, ids = [], fresh, held, target, onStart }) {
  const things = quest.things ?? {};
  return (
    <div class="quest-bag" aria-label="your bag">
      <span class="quest-bag-icon" aria-hidden="true">🎒</span>
      <div class="quest-bag-slots">
        {ids.length === 0 && <span class="quest-bag-empty" aria-hidden="true" />}
        {ids.map((id) => (
          <button
            key={id} type="button" data-thing={id} aria-label={things[id]?.name ?? id}
            class={`quest-thing ${id === fresh ? 'is-fresh' : ''} ${id === held ? 'is-held' : ''} ${id === target ? 'is-target' : ''}`}
            onPointerDown={onStart ? (e) => onStart(e, id) : undefined}
            onClick={onStart ? undefined : () => say(things[id]?.name ?? '')}
          >
            <ThingPic thing={things[id]} />
          </button>
        ))}
      </div>
    </div>
  );
}

/** The thing under her finger while she drags it (fixed to the viewport, moved by transform only). */
export function DragGhost({ quest, ghost }) {
  if (!ghost) return null;
  return (
    <span class="quest-ghost" style={{ transform: `translate(${ghost.x}px, ${ghost.y}px) translate(-50%, -50%)` }} aria-hidden="true">
      <ThingPic thing={quest.things?.[ghost.id]} />
    </span>
  );
}
