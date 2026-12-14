// The phone's Friends app with live play on (PLAN T5.2; lib/family.js). Her sister's face (lit when she is home), and
// three big buttons: visit (knock), a picture message, a gift.
//   Messages from her sister: bubbles, oldest first. A phrase at or below her own stage shows its words; above it only
//   its picture, and the speaker says it (BP-A). A speaker on every phrase bubble: tap to hear.
//   Send a message: the phrases at HER stage (lib/chat.js phrasesFor), each a tile that says itself when tapped, and
//   stickers (no reading). Tap one or both, then the paper plane. No free text exists anywhere here.
//   Send a gift: the shop pieces her sister does not own yet (lib/gifts.js giftable), each with its price; a tap asks
//   (tick / cross, rewards/ShopConfirm.jsx, the shop's own two-tap buy), and the tick sends it and pays, once.
// Nothing of her sister's progress is shown: no sparkles, counts or stages (BP-E). Her own sparkles show in the top bar.
import { useEffect, useState } from 'preact/hooks';
import { family } from '../../lib/family.js';
import { phrasesFor, phrase, canRead, STICKERS, stickerEmoji } from '../../lib/chat.js';
import { giftable, sentTo } from '../../lib/gifts.js';
import { getSparkles } from '../../lib/rewards.js';
import { wearArt } from '../../lib/shop.js';
import { profileStore } from '../../lib/store.js';
import { say } from '../../lib/audio.js';
import { play } from '../../lib/sfx.js';
import { Icon, Twinkle } from '../Icon.jsx';
import { Speaker } from './PhoneIcons.jsx';
import { SisterFace } from '../family/Family.jsx';
import { ShopConfirm } from '../rewards/ShopConfirm.jsx';
import '../../styles/family.css';

const BASE = import.meta.env.BASE_URL;
const thumbOf = (it) => (it.kind === 'wear' ? wearArt(it.id)?.src : it.kind === 'room' ? `art/thumb/room-${it.id}.webp` : `art/thumb/${it.id}.webp`);

function Bubble({ m, stage, fam }) {
  const p = m.phraseId ? phrase(m.phraseId) : null;
  const readable = p && canRead(m.phraseId, stage);
  const from = fam.sisters.find((x) => x.kidId === m.from);
  return (
    <div class="bubble-row sis-row">
      <SisterFace recipe={from?.recipe} size={48} />
      <div class={`bubble friend sis-bubble ${p && !readable ? 'narrated' : ''}`} onClick={p && !readable ? () => say(p.text) : undefined}>
        {p && (readable ? <span class="bubble-text">{p.text}</span> : <span class="sis-pic" aria-label={p.text}>{p.picture}</span>)}
        {m.stickerId && <span class="sis-sticker" aria-hidden="true">{stickerEmoji(m.stickerId)}</span>}
      </div>
      {p && <button type="button" class="speak-btn" aria-label="Hear it" onClick={() => say(p.text)}><Speaker /></button>}
    </div>
  );
}

function Compose({ to, stage, onSent }) {
  const [ph, setPh] = useState(null);
  const [st, setSt] = useState(null);
  const [busy, setBusy] = useState(false);
  const mine = phrasesFor(stage);
  const send = async () => {
    if (busy || (!ph && !st)) return;
    setBusy(true);
    const res = await family.sendMsg(to, { phraseId: ph ?? undefined, stickerId: st ?? undefined });
    setBusy(false);
    if (res.ok) {
      play('pop');
      say('Sent!');
      onSent();
    } else say("Let's try again later.");
  };
  return (
    <div class="sis-compose">
      {mine.length > 0 && (
        <div class="sis-phrases" role="group" aria-label="Words to send">
          {mine.map((p) => (
            <button key={p.id} type="button" class={`sis-phrase ${ph === p.id ? 'is-on' : ''}`} aria-pressed={ph === p.id}
              onClick={() => { say(p.text); setPh(ph === p.id ? null : p.id); }}>
              <span class="sis-phrase-pic" aria-hidden="true">{p.picture}</span>
              <span class="bubble-text">{p.text}</span>
            </button>
          ))}
        </div>
      )}
      <div class="sis-stickers" role="group" aria-label="Stickers">
        {STICKERS.map((s) => (
          <button key={s.id} type="button" class={`sis-stk ${st === s.id ? 'is-on' : ''}`} aria-pressed={st === s.id} aria-label={s.id}
            onClick={() => setSt(st === s.id ? null : s.id)}>{s.emoji}</button>
        ))}
      </div>
      <button type="button" class="family-btn is-yes sis-send" aria-label="Send" disabled={busy || (!ph && !st)} onClick={send}>
        <Icon name="send" size={44} />
      </button>
    </div>
  );
}

function GiftShop({ to, sister, profileId, onSent }) {
  const store = profileStore(profileId);
  const [ask, setAsk] = useState(null);
  const [, bump] = useState(0);
  const list = giftable(sister.owned, sentTo(store, to));
  const confirm = async () => {
    const it = ask;
    setAsk(null);
    if (!it) return;
    if (getSparkles(store) < it.price) return say('Read more words to earn sparkles!');
    const res = await family.sendGift(to, it.id);
    bump((n) => n + 1);
    if (res.ok) {
      play('gift');
      say('Sent!');
      onSent();
    } else if (res.reason === 'short') say('Read more words to earn sparkles!');
    else say("Let's try again later.");
  };
  if (!list.length) return <p class="friends-line">{sister.nick} has them all!</p>;
  return (
    <>
      <div class="sis-gifts" role="group" aria-label="Gifts for your sister">
        {list.map((it) => (
          <button key={it.id} type="button" class="drawer-tile is-shop sis-gift" aria-label={`${it.label}, ${it.price} sparkles`} onClick={() => setAsk(it)}>
            <img src={`${BASE}${thumbOf(it)}`} alt="" draggable={false} loading="lazy" />
            <span class="shop-badge" aria-hidden="true"><Twinkle size={22} /><span>{it.price}</span></span>
          </button>
        ))}
      </div>
      {ask && <ShopConfirm item={ask} balance={getSparkles(store)} onYes={confirm} onNo={() => setAsk(null)} />}
    </>
  );
}

/** view = { sub: 'list' | 'compose' | 'gift', to } is the phone's (screens/Phone.jsx), so its back button steps back here. */
export function FriendsApp({ fam, profileId, stage, view, go, onSparkles }) {
  const [sent, setSent] = useState(false);
  useEffect(() => { if (view.sub === 'list' && fam.unread) family.markRead(); }, [view.sub, fam.unread]);
  const done = () => {
    setSent(true);
    onSparkles?.();
    setTimeout(() => setSent(false), 1600);
    go('list');
  };
  if (!fam.ready || !fam.sisters.length) {
    return (
      <div class="friends-card">
        <p class="friends-line">No one is around right now.</p>
        <button type="button" class="speak-btn big" aria-label="Hear it" onClick={() => say('No one is around right now.')}><Speaker size={34} /></button>
      </div>
    );
  }
  const sister = fam.sisters.find((x) => x.kidId === view.to);
  if (view.sub === 'compose' && sister) return <Compose to={sister.kidId} stage={stage} onSent={done} />;
  if (view.sub === 'gift' && sister) return <GiftShop to={sister.kidId} sister={sister} profileId={profileId} onSent={done} />;
  const visiting = Object.keys(fam.guests);
  return (
    <div class="sis-app">
      {fam.sisters.map((x) => (
        <div key={x.kidId} class="sis-card">
          <SisterFace recipe={x.recipe} size={88} lit={x.home} label={x.home ? `${x.nick} is home` : x.nick} />
          <button type="button" class="sis-nick" onClick={() => say(x.nick)}>{x.nick}</button>
          <div class="sis-acts">
            {x.home && !visiting.includes(x.kidId) && (
              <button type="button" class="family-btn" aria-label={`Visit ${x.nick}`} disabled={!fam.connected || !!fam.out}
                onClick={() => { say('Knock, knock!'); family.knock(x.kidId); }}><Icon name="door" size={40} /></button>
            )}
            <button type="button" class="family-btn" aria-label={`A message for ${x.nick}`} disabled={!fam.connected}
              onClick={() => { say('Messages'); go('compose', x.kidId); }}><Icon name="send" size={40} /></button>
            <button type="button" class="family-btn" aria-label={`A gift for ${x.nick}`} disabled={!fam.connected}
              onClick={() => { say('Gift'); go('gift', x.kidId); }}><Icon name="gift" size={40} /></button>
          </div>
        </div>
      ))}
      {sent && <p class="sis-sent" role="status"><Icon name="check" size={36} /></p>}
      <div class="chat-body sis-inbox" aria-label="Messages from your sister">
        {fam.inbox.msgs.slice(-20).map((m) => <Bubble key={m.id} m={m} stage={stage} fam={fam} />)}
      </div>
    </div>
  );
}
