// Live play between the twins, each on her own tablet (PLAN T5.2): who is home, knocking and visits, gifts and picture
// messages. One session for the girl playing, kept across screens (the room and the phone are both "home"), so
// opening the phone never sends a visiting sister away. Built on lib/live.js (loaded only on a joined device); with no
// family, a parent device or a girl not linked to the family, `on` stays false and nothing here does anything, so the
// single-player game is untouched.
//
//   const fam = useFamily(profileId, 'home' | 'visit')    the state below; the screen counts as home / visiting while shown
//   fam = { on, ready, connected, myKid, sisters:[{kidId, nick, recipe, owned, home}], guests:{kidId: presence},
//           rooms:{sisterKid: {kidId: presence}} (who is in each sister's room: the host and her guest on a visit),
//           door:[kidId] (knocking, unanswered), out: null | {host, phase}, visitOver, inbox:{msgs, gifts}, unread }
//   out.phase: 'waiting' (she knocked), 'in' (come in: go to the visit screen), 'no' | 'later' (back home, calmly)
//   family.knock(host) / family.cancelKnock() / family.clearOut()
//   family.answer(guestKid, 'in' | 'no') / family.seeOut(guestKid)         the host
//   family.enterVisit(host, pos) / family.leaveVisit()                     the guest
//   family.watchHome(host, cb) -> off       her sister's saved room, live (cb gets the raw home; pass it to normalizeRoom)
//   family.move({x, y, expr, seat, hop})    where she is (the room stage reports it; lib/live.js throttles the writes)
//   family.publishHome(room)                her saved layout, for a visiting sister (on start and on every save)
//   family.sendGift(toKid, itemId) -> {ok, reason?}   family.openGift(gift) -> lib/gifts.js openGift result
//   family.sendMsg(toKid, {phraseId, stickerId}) -> {ok}   family.markRead()
//
// No clock is ever shown to either girl: an unanswered knock simply ends after KNOCK_WAIT_MS with a calm "maybe later",
// and nothing about it lasts (the knock is removed, and the server removes it anyway if her tablet closes).
// BP-E: nothing of one girl's progress is read or shown here; sparkles are only ever her own.
import { useEffect, useState } from 'preact/hooks';
import { liveState, loadLive } from './live-local.js';
import { profileStore } from './store.js';
import { getRecipe } from './profiles.js';
import { getSparkles, spend } from './rewards.js';
import { ownedIds, priceOf } from './shop.js';
import { noteSent, openGift as unwrap, sentTo, wasOpened } from './gifts.js';

export const KNOCK_WAIT_MS = 40 * 1000; // she waits this long for an answer (never shown as a clock)
export const KNOCK_FRESH_MS = 60 * 1000; // an unanswered knock older than this is not rung (a tablet that crashed)
const AWAY_GRACE_MS = 3000; // moving between the room and the phone does not make her blink offline
const SEND_TIMEOUT_MS = 8000;
const HOME_PUBLISH_MS = 600;
const READ_KEY = 'sister-read';

const OFF = Object.freeze({ on: false, ready: false, connected: false, myKid: null, profileId: null, sisters: [], guests: {}, rooms: {}, door: [], out: null, visitOver: null, inbox: { msgs: [], gifts: [] }, unread: 0 });
let S = OFF;
const subs = new Set();
const emit = (patch) => {
  S = { ...S, ...patch };
  subs.forEach((cb) => cb(S));
};
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

let ses = null; // { profileId, myKid, live, offs, scopes, grace, rooms, kids, out, ... }

function stop() {
  const s = ses;
  ses = null;
  if (!s) return;
  clearTimeout(s.grace);
  clearInterval(s.tick);
  goIdle(s);
  s.offs.forEach((off) => off());
  Object.values(s.rooms).forEach((off) => off());
  S = OFF;
  subs.forEach((cb) => cb(S));
}

function start(profileId) {
  stop();
  const st = liveState();
  const myKid = st?.role === 'kid' ? st.kids?.[profileId] : null;
  if (!myKid) {
    S = { ...OFF, profileId };
    return;
  }
  const s = { profileId, myKid, live: null, offs: [], scopes: { home: 0, visit: 0 }, grace: 0, rooms: {}, kids: {}, homes: {}, knocks: {}, out: null, lastPos: null, visiting: null, homeTimer: 0 };
  ses = s;
  S = { ...OFF, on: true, profileId, myKid };
  loadLive().then((m) => {
    if (ses !== s) return;
    s.live = m.getLive();
    wire(s);
  }).catch(() => { /* offline and the chunk is not cached: play alone */ });
}

const store = () => profileStore(ses.profileId);
const readIds = () => new Set(Object.keys(store().get(READ_KEY, {}) || {}));
const unreadOf = (msgs) => {
  const read = readIds();
  return msgs.filter((m) => !read.has(m.id)).length;
};

function sistersOf(s) {
  return Object.entries(s.kids).filter(([k]) => k !== s.myKid).map(([kidId, k]) => ({ kidId, nick: k.nick, recipe: k.recipe, owned: k.owned || [], home: !!s.homes[kidId] }));
}

function wire(s) {
  const { live, myKid } = s;
  s.offs.push(live.onStatus((st) => emit({ connected: !!st.connected })));
  // Every girl in the family, and for each sister her own room's presence: she is home when she is in it.
  s.offs.push(live.kids.subscribe((kids) => {
    if (ses !== s || !kids) return;
    s.kids = kids;
    for (const kidId of Object.keys(kids)) {
      if (kidId === myKid || s.rooms[kidId]) continue;
      s.rooms[kidId] = live.presence.subscribe(kidId, (p) => {
        if (ses !== s) return;
        s.homes[kidId] = !!p?.[kidId];
        s.roomOf = { ...(s.roomOf || {}), [kidId]: p || {} };
        // the sister went away while she was knocking: she is not coming to the door
        if (s.out?.host === kidId && !s.visiting && S.out?.phase === 'waiting' && !s.homes[kidId]) finishKnock(s, 'later');
        emit({ sisters: sistersOf(s), rooms: s.roomOf });
      });
    }
    emit({ sisters: sistersOf(s) });
  }));
  // Her own room: the guest in it (a sister she let in).
  s.offs.push(live.presence.subscribe(myKid, (p) => {
    if (ses !== s) return;
    emit({ guests: Object.fromEntries(Object.entries(p || {}).filter(([k]) => k !== myKid)) });
  }));
  // Her door: who knocks (unanswered, fresh) and who holds a pass.
  const door = () => {
    const now = live.serverNow();
    return Object.entries(s.knocks).filter(([k, v]) => k !== myKid && v && !v.ans && now - (v.t || 0) < KNOCK_FRESH_MS).map(([k]) => k);
  };
  s.offs.push(live.knocks.subscribe(myKid, (k) => {
    if (ses !== s) return;
    s.knocks = k || {};
    emit({ door: door() });
  }));
  s.tick = setInterval(() => ses === s && emit({ door: door() }), 10000);
  // Her inbox. A gift she already opened (on this tablet) is just cleared; the rest wait as wrapped boxes.
  s.offs.push(live.inbox(myKid, (box) => {
    if (ses !== s) return;
    const st = store();
    const gifts = (box.gifts || []).filter((g) => {
      if (!wasOpened(st, g.id)) return true;
      live.claimGift(myKid, g.id).catch(() => {});
      return false;
    });
    const msgs = box.msgs || [];
    emit({ inbox: { msgs, gifts }, unread: unreadOf(msgs) });
  }));
  live.publishOwned(myKid, ownedIds(store())).catch(() => {});
  emit({ ready: true, sisters: sistersOf(s) });
  if (s.scopes.home > 0 && !s.visiting) enterHome(s);
}

// ---- where she is ---------------------------------------------------------------------------------------------------
function enterHome(s) {
  if (!s.live || s.visiting) return;
  const at = s.live.presence.where();
  if (at?.room === s.myKid) return;
  const pos = s.lastPos || {};
  s.live.presence.enter(s.myKid, { kidId: s.myKid, x: pos.x, y: pos.y, expr: pos.expr, seat: pos.seat ?? null, hop: pos.hop ?? 0, recipe: getRecipe(s.profileId) })
    .then(() => s.lastPos && s.live.presence.move(s.lastPos)) // she may have moved while it connected
    .catch(() => {});
}

/** Off every live screen (a quest, the map, the closet) or the tablet put away: she is not home, and no visit goes on. */
function goIdle(s) {
  if (!s.live) return;
  s.live.presence.leave().catch(() => {});
  for (const g of Object.keys(S.guests || {})) s.live.knocks.end(s.myKid, g).catch(() => {});
  if (s.out) finishKnock(s, null);
  if (s.visiting) {
    s.live.knocks.end(s.visiting, s.myKid).catch(() => {});
    s.visiting = null;
  }
}

function attach(profileId, scope) {
  if (ses?.profileId !== profileId) start(profileId);
  const s = ses;
  if (!s) return () => {};
  clearTimeout(s.grace);
  s.scopes[scope]++;
  if (scope === 'home') enterHome(s);
  return () => {
    s.scopes[scope]--;
    if (ses !== s || s.scopes.home + s.scopes.visit > 0) return;
    clearTimeout(s.grace);
    s.grace = setTimeout(() => ses === s && s.scopes.home + s.scopes.visit === 0 && goIdle(s), AWAY_GRACE_MS);
  };
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    const s = ses;
    if (!s) return;
    if (document.visibilityState === 'hidden') {
      if (s.visiting) emit({ visitOver: s.visiting });
      goIdle(s);
    } else if (s.scopes.home > 0) enterHome(s);
  });
}

// ---- knocking (the guest) ---------------------------------------------------------------------------------------------
function finishKnock(s, phase) {
  const o = s.out;
  if (!o) return;
  clearTimeout(o.timer);
  if (phase !== 'in') {
    o.off?.();
    s.out = null;
    s.live.knocks.end(o.host, s.myKid).catch(() => {});
  }
  emit({ out: phase ? { host: o.host, phase } : null });
}

async function knock(host) {
  const s = ses;
  if (!s?.live || s.out || s.visiting) return;
  const o = { host, timer: 0, off: null };
  s.out = o;
  emit({ out: { host, phase: 'waiting' }, visitOver: null });
  try {
    await s.live.knocks.knock(host, s.myKid);
  } catch {
    if (s.out === o) finishKnock(s, 'later');
    return;
  }
  if (s.out !== o) return s.live.knocks.end(host, s.myKid).catch(() => {}); // she took it back meanwhile
  o.timer = setTimeout(() => s.out === o && finishKnock(s, 'later'), KNOCK_WAIT_MS);
  let wasIn = false;
  o.off = s.live.knocks.watch(host, s.myKid, (v) => {
    if (ses !== s) return;
    if (v?.ans === 'in' && !wasIn) {
      wasIn = true;
      clearTimeout(o.timer);
      emit({ out: { host, phase: 'in' } });
    } else if (v?.ans === 'no' && s.out === o) finishKnock(s, 'no');
    else if (!v && wasIn) {
      // the pass is gone: her sister said bye, or her tablet went away
      o.off?.();
      if (s.out === o) s.out = null;
      emit({ visitOver: host, out: null });
    }
  });
}

// ---- visiting (the guest) -----------------------------------------------------------------------------------------------
async function enterVisit(host, pos = {}) {
  const s = ses;
  if (!s?.live) return false;
  s.visiting = host;
  s.lastPos = { ...pos };
  try {
    await s.live.presence.enter(host, { kidId: s.myKid, x: pos.x, y: pos.y, expr: pos.expr, seat: null, hop: 0, recipe: getRecipe(s.profileId) });
    return true;
  } catch {
    s.visiting = null;
    emit({ visitOver: host });
    return false;
  }
}
async function leaveVisit() {
  const s = ses;
  if (!s?.live) return;
  const host = s.visiting;
  s.visiting = null;
  s.out?.off?.();
  s.out = null;
  emit({ out: null, visitOver: null });
  await s.live.presence.leave().catch(() => {});
  if (host) await s.live.knocks.end(host, s.myKid).catch(() => {});
}

// ---- the host -------------------------------------------------------------------------------------------------------------
const answer = (guest, ans) => ses?.live?.knocks.answer(ses.myKid, guest, ans).catch(() => {});
const seeOut = (guest) => ses?.live?.knocks.end(ses.myKid, guest).catch(() => {});

function move(state) {
  const s = ses;
  if (!s) return;
  s.lastPos = { ...state };
  if (s.live?.presence.where()) s.live.presence.move(state);
}

function publishHome(room) {
  const s = ses;
  if (!s?.live) return;
  clearTimeout(s.homeTimer);
  s.homeTimer = setTimeout(() => ses === s && s.live.homes.publish(s.myKid, room).catch(() => {}), HOME_PUBLISH_MS);
}

// ---- gifts and messages -------------------------------------------------------------------------------------------------
let sending = false;
/** She buys `itemId` for her sister: the server takes the gift first, and only then her sparkles go (once). */
async function sendGift(toKid, itemId) {
  const s = ses;
  if (!s?.live || !S.connected) return { ok: false, reason: 'offline' };
  if (sending) return { ok: false, reason: 'busy' };
  const st = store();
  const price = priceOf(itemId);
  if (getSparkles(st) < price) return { ok: false, reason: 'short' };
  if (sentTo(st, toKid).includes(itemId) || S.sisters.find((x) => x.kidId === toKid)?.owned.includes(itemId)) return { ok: false, reason: 'has' };
  sending = true;
  try {
    await withTimeout(s.live.sendGift(s.myKid, toKid, itemId), SEND_TIMEOUT_MS);
  } catch {
    return { ok: false, reason: 'offline' };
  } finally {
    sending = false;
  }
  spend(st, price);
  noteSent(st, toKid, itemId);
  return { ok: true };
}

/** Unwraps one of her gifts: hers at once (lib/gifts.js), then cleared from the server so no tablet opens it again. */
function openGift(gift) {
  const s = ses;
  if (!s) return { already: true };
  const res = unwrap(store(), gift);
  emit({ inbox: { ...S.inbox, gifts: S.inbox.gifts.filter((g) => g.id !== gift.id) } });
  if (s.live) {
    s.live.claimGift(s.myKid, gift.id).catch(() => {});
    s.live.publishOwned(s.myKid, ownedIds(store())).catch(() => {});
  }
  return res;
}

async function sendMsg(toKid, { phraseId, stickerId }) {
  const s = ses;
  if (!s?.live || !S.connected) return { ok: false };
  try {
    await withTimeout(s.live.sendMsg(s.myKid, toKid, { phraseId, stickerId }), SEND_TIMEOUT_MS);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

function markRead() {
  if (!ses) return;
  const read = Object.fromEntries(S.inbox.msgs.map((m) => [m.id, true])); // only ids that still exist: it never grows forever
  store().set(READ_KEY, read);
  emit({ unread: 0 });
}

/** Her own owned list changed (she bought something): her sister's gift list should leave it out. */
const ownedChanged = () => ses?.live?.publishOwned(ses.myKid, ownedIds(store())).catch(() => {});

export const family = {
  get: () => S,
  subscribe: (cb) => (subs.add(cb), () => subs.delete(cb)),
  attach, knock, cancelKnock: () => ses && finishKnock(ses, null), clearOut: () => emit({ out: null }),
  answer, seeOut, enterVisit, leaveVisit, move,
  publishHome, sendGift, openGift, sendMsg, markRead, ownedChanged,
  watchHome: (host, cb) => (ses?.live ? ses.live.homes.subscribe(host, cb) : () => {}),
  /** Tests: forget the session. */
  _reset: stop,
};

/** The family state for this girl; the calling screen counts as 'home' (room, phone) or 'visit' while it is shown. */
export function useFamily(profileId, scope = 'home') {
  const [s, set] = useState(() => (S.profileId === profileId ? S : OFF));
  useEffect(() => {
    const off = family.subscribe(set);
    const detach = attach(profileId, scope);
    set(S);
    return () => {
      off();
      detach();
    };
  }, [profileId, scope]);
  return s;
}
