// The two-tap buy (PLAN T4.2): tap a priced piece in the drawer (tap 1), then the tick here (tap 2). Pictures and
// numbers only: the price is a twinkle and a number, the tick buys, the cross keeps looking. Too few sparkles: the
// tick is dimmed and the narrator says where sparkles come from. Nothing is charged on the first tap, and a piece she
// owns is never charged again (rewards.buy).
import { artOf } from '../../lib/room.js';
import { wearArt } from '../../lib/shop.js';
import { Icon, Twinkle } from '../Icon.jsx';
import '../../styles/rewards.css';

const BASE = import.meta.env.BASE_URL;

export function ShopConfirm({ item, balance, onYes, onNo }) {
  const art = item.kind === 'wear' ? wearArt(item.id) : artOf({ kind: item.kind, id: item.id });
  const can = balance >= item.price;
  return (
    <div class="shop-scrim" onClick={onNo}>
      <div class="shop-card" role="dialog" aria-label={`${item.label}, ${item.price} sparkles`} onClick={(e) => e.stopPropagation()}>
        <div class={`shop-pic ${art.room ? 'is-room' : ''} ${art.wear ? 'is-wear' : ''}`}>
          <img src={`${BASE}${art.src}`} alt="" draggable={false} style={art.filter ? { filter: art.filter } : undefined} />
        </div>
        <div class="shop-price" aria-label={`${item.price} sparkles`}>
          <Twinkle size={40} />
          <span>{item.price}</span>
        </div>
        <div class="shop-actions">
          <button type="button" class="round-btn shop-no" aria-label="Not now" onClick={onNo}><Icon name="close" size={40} /></button>
          <button type="button" class={`shop-yes ${can ? '' : 'is-short'}`} aria-label={can ? 'Get it' : 'Not enough sparkles yet'} aria-disabled={!can} onClick={onYes}>
            <Icon name="check" size={48} />
          </button>
        </div>
      </div>
    </div>
  );
}
