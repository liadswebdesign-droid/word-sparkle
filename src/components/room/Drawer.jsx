// The furniture drawer (decorate mode): everything she owns as big tiles in a strip along the bottom. Drag a tile up
// into the room, or just tap it to drop the piece on the floor (the no-drag way). While a piece is being dragged
// the drawer slides out of the way, so the front of the floor is reachable.
import { inventory } from '../../lib/room.js';

const BASE = import.meta.env.BASE_URL;

export function Drawer({ profileId, r }) {
  return (
    <div class={`room-drawer ${r.dragging ? 'is-away' : ''}`} role="region" aria-label="Furniture">
      <div class="drawer-strip">
        {inventory(profileId).map((f) => (
          <button key={f.id} type="button" class="drawer-tile" aria-label={f.label} onPointerDown={(e) => r.pickTile(e, f.id)}
            onClick={(e) => { if (e.detail === 0) r.addTile(f.id); }}>
            <img src={`${BASE}${f.src}`} alt="" draggable={false} loading="lazy" />
          </button>
        ))}
      </div>
    </div>
  );
}
