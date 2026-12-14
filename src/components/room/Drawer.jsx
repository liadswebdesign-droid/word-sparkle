// The furniture drawer (decorate mode): everything she owns as big tiles in a strip along the bottom. Drag a tile up
// into the room, or just tap it to drop the piece on the floor (the no-drag way). While a piece is being dragged
// the drawer slides out of the way, so the front of the floor is reachable.
// T4.2: two tabs on the left (furniture / walls). After the pieces she owns come the ones she could still get, shown
// with a price; a tap asks (tick / cross, rewards/ShopConfirm.jsx) and only the tick buys. The basics are all free.
// Tiles show the small `thumb` pictures (recolours baked in): the full 1024 px art was decoded at 6x its drawn size, 24 times.
import { useState } from 'preact/hooks';
import { inventory, ownedRooms, ROOMS, shopFurniture } from '../../lib/room.js';
import { buy, getSparkles } from '../../lib/rewards.js';
import { shopItem } from '../../lib/shop.js';
import { profileStore } from '../../lib/store.js';
import { say } from '../../lib/audio.js';
import { play } from '../../lib/sfx.js';
import { Twinkle } from '../Icon.jsx';
import { RoomIcon } from './RoomIcons.jsx';
import { RewardIcon } from '../rewards/RewardIcons.jsx';
import { ShopConfirm } from '../rewards/ShopConfirm.jsx';

const BASE = import.meta.env.BASE_URL;

const Price = ({ n }) => (
  <span class="shop-badge" aria-hidden="true"><Twinkle size={22} /><span>{n}</span></span>
);

export function Drawer({ profileId, r, onBought }) {
  const [tab, setTab] = useState('furniture');
  const [ask, setAsk] = useState(null); // the shop item she is looking at
  const [fresh, setFresh] = useState(null); // the id just bought (a small pop)
  const store = profileStore(profileId);

  const confirm = () => {
    const it = ask;
    if (!it) return;
    const bal = getSparkles(store);
    if (bal < it.price) {
      say('Read more words to earn sparkles!');
      return setAsk(null);
    }
    const res = buy(store, it.id);
    if (res.ok) {
      play('gift');
      say('Yours!');
      setFresh(it.id);
      if (it.kind === 'room') r.setBg(it.id);
      onBought?.();
    }
    setAsk(null);
  };

  const wallTiles = ROOMS.map((room) => ({ room, owned: ownedRooms(profileId).some((x) => x.id === room.id) }));
  return (
    <>
    <div class={`room-drawer ${r.dragging ? 'is-away' : ''}`} role="region" aria-label="Furniture">
      <div class="drawer-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'furniture'} class={`drawer-tab ${tab === 'furniture' ? 'is-active' : ''}`} aria-label="Furniture" onClick={() => setTab('furniture')}>
          <RoomIcon name="sofa" />
        </button>
        <button type="button" role="tab" aria-selected={tab === 'walls'} class={`drawer-tab ${tab === 'walls' ? 'is-active' : ''}`} aria-label="Rooms" onClick={() => setTab('walls')}>
          <RewardIcon name="wall" />
        </button>
      </div>
      <div class="drawer-strip">
        {tab === 'furniture' && (
          <>
            {inventory(profileId).map((f) => (
              <button key={f.id} type="button" class={`drawer-tile ${fresh === f.id ? 'shop-fresh' : ''}`} aria-label={f.label} onPointerDown={(e) => r.pickTile(e, f.id)}
                onClick={(e) => { if (e.detail === 0) r.addTile(f.id); }}>
                <img src={`${BASE}${f.thumb}`} alt="" draggable={false} loading="lazy" />
              </button>
            ))}
            {shopFurniture(profileId).map((f) => (
              <button key={f.id} type="button" class="drawer-tile is-shop" aria-label={`${f.label}, ${shopItem(f.id).price} sparkles`} onClick={() => setAsk(shopItem(f.id))}>
                <img src={`${BASE}${f.thumb}`} alt="" draggable={false} loading="lazy" />
                <Price n={shopItem(f.id).price} />
              </button>
            ))}
          </>
        )}
        {tab === 'walls' && wallTiles.map(({ room, owned }) => (
          <button key={room.id} type="button" class={`drawer-tile is-wall ${owned ? '' : 'is-shop'} ${r.room.bg === room.id ? 'is-current' : ''} ${fresh === room.id ? 'shop-fresh' : ''}`}
            aria-label={owned ? room.label : `${room.label}, ${shopItem(room.id).price} sparkles`}
            aria-pressed={owned ? r.room.bg === room.id : undefined}
            onClick={() => (owned ? (r.setBg(room.id), say(room.label)) : setAsk(shopItem(room.id)))}>
            <img src={`${BASE}${room.thumb}`} alt="" draggable={false} loading="lazy" />
            {!owned && <Price n={shopItem(room.id).price} />}
          </button>
        ))}
      </div>
    </div>
    {ask && <ShopConfirm item={ask} balance={getSparkles(store)} onYes={confirm} onNo={() => setAsk(null)} />}
    </>
  );
}
