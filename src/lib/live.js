// Live play client (PLAN T5.1). The ONLY module that imports Firebase; it is a lazy chunk, loaded through
// lib/live-local.js loadLive() once a device has joined a family (or from the parent area to join one). Design, data
// layout and rules: app/docs/live.md; the rules themselves are built by lib/live-schema.js.
//
//   const live = (await loadLive()).getLive();
//   await live.createFamily({ role })            -> { familyCode, parentCode }  (shown once to the grown-up)
//   await live.joinFamily(code, { parentCode })  -> { ok, role } | { ok:false, reason:'bad-code'|'wrong-code'|'wrong-parent-code'|'offline' }
//   live.status() / live.onStatus(cb)            -> { joined, role, connected, uid, kids:{profileId: kidId} }
//   await live.publishKid({ profileId, nick, recipe, kidId?, owned? })  -> kidId   (kidId given = link to that existing girl)
//   await live.publishOwned(kidId, ids)          the shop pieces she owns (so her sister's gift list leaves them out)
//   live.kids.subscribe(cb)                      cb({ kidId: {nick, recipe, owned:[ids]} })  every girl in the family
//   live.homes.publish(kidId, room) / live.homes.subscribe(kidId, cb)
//   live.presence.enter(roomKidId, {kidId, x, y, expr, recipe, seat?, hop?}) / .move({x, y, expr, recipe?, seat?, hop?})
//                                                / .leave()   seat = the uid of the piece she sits on (lib/room.js), null =
//                                                standing; hop = a counter (a new value is one hop). In her sister's room
//                                                only after the sister let her in (knocks below), else the server refuses.
//   live.presence.subscribe(roomKidId, cb)       cb({ kidId: {x, y, expr, recipe, seat?, hop?, t} })  fresh entries only
//   live.knocks.knock(hostKid, guestKid)         she knocks on her sister's door (removed if her line drops)
//   live.knocks.watch(hostKid, guestKid, cb)     cb({t, ans} | null): her own knock and the answer
//   live.knocks.subscribe(hostKid, cb)           cb({ guestKid: {t, ans?} }): who is at the door / let in
//   live.knocks.answer(hostKid, guestKid, ans)   'in' (come in: the pass for the whole visit) | 'no' (not now)
//   live.knocks.end(hostKid, guestKid)           takes the knock / pass away (either girl), and the host sees a guest out
//   live.matches.ask(hostKid, guestKid, game)    a word game together (T5.4d): the host asks (removed if her line drops)
//   live.matches.watch(hostKid, guestKid, cb)    cb({game, t, ans?, moves:[...]} | null, error?); moves in order, each the very
//                                                object that was played (null for one that is not a move)
//   live.matches.answer(hostKid, guestKid, ans)  the guest, once: 'in' (play) | 'no' (not now)
//   live.matches.send(hostKid, guestKid, move)   appends her move; rejects when the match is gone or the rules refuse it
//   live.matches.end(hostKid, guestKid)          takes the match away (either girl)
//   await live.sendGift(fromKid, toKid, itemId) / await live.sendMsg(fromKid, toKid, {phraseId, stickerId})
//   live.inbox(kidId, cb)                        cb({ msgs:[...], gifts:[...] }), oldest first; deletes msgs > 60 days
//   await live.removeMsg(kidId, id) / await live.claimGift(kidId, id)
//   live.progress.push(kidId, date, record)      local outbox first, then the server copy (retried when online)
//   live.progress.readAll(cb)                    parent devices only: cb({ kidId: {date: mergedRecord} }, error?)
//   await live.syncDevice()                      refresh everything this device owns (lib/live-local.js startLiveSync)
//   await live.leaveFamily()
// Every subscribe returns an unsubscribe function. Nothing here ever throws into the game: the UI awaits what it
// needs and treats a rejection as "not now".
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import {
  connectDatabaseEmulator, endAt, get, getDatabase, goOffline, goOnline, onDisconnect, onValue, orderByChild, push,
  query, ref, remove, serverTimestamp, set, update,
} from 'firebase/database';
import { firebaseConfig } from './firebase-config.js';
import { familyIdFor, formatCode, newCode, newKidId, parentKeyFor, KID_RE } from './live-code.js';
import { allowLists, listFrom, moveFrom, WEAR_SLOTS, COORD_MAX, HOME_MAX_ITEMS, ITEM_ID_RE, MSG_RETENTION_MS, NICK_RE, STAGE_MAX } from './live-schema.js';
import { local as appLocal } from './live-local.js';
import { normalizeRecipeV2 } from '../avatar/recipe.js';
import { normalizeRoom } from './room.js';
import { ownedIds } from './shop.js';
import { createHistory } from '../engine/history.js';

export const PRESENCE_STALE_MS = 60 * 1000; // an entry not refreshed for this long is hidden (a crashed tab)
export const HEARTBEAT_MS = 20 * 1000; // she stands still: refresh t so the sister keeps seeing her
export const MOVE_EVERY_MS = 50; // at most 20 position writes a second; the last position always goes out
const CONNECT_WAIT_MS = 8000;

const LISTS = allowLists();
const inList = (name, v) => typeof v === 'string' && LISTS[name].includes(v);
const nowMs = () => Date.now();

// ---- clean values: the client never sends what the rules would refuse ---------------------------------------------
export function cleanNick(nick) {
  const s = String(nick ?? '').replace(/[^A-Za-z0-9 .'-]/g, '').replace(/\s+/g, ' ').trim().replace(/^[^A-Za-z]+/, '').slice(0, 12).trim();
  return NICK_RE.test(s) ? s : 'Friend';
}
export function cleanRecipe(recipe) {
  const r = normalizeRecipeV2(recipe);
  const out = { v: 2, skin: r.skin, hair: r.hair, hairColor: r.hairColor, outfit: r.outfit, face: r.face };
  for (const s of WEAR_SLOTS) if (inList(s, r[s])) out[s] = r[s]; // worn pieces (hat, glasses, ...): only those she has on
  if (inList('pets', r.pet)) out.pet = r.pet;
  return out;
}
/**
 * Her stored layout -> the home copy. lib/room.js owns the layout (its units, versions and item cap); normalizeRoom
 * brings any stored version up to date, and this keeps only the fields the rules allow: {id, x, y, flip, uid?, z?},
 * and her seat (the uid of a sittable piece in it) when she sits.
 */
export function cleanRoom(room) {
  const r = normalizeRoom(room);
  const coord = (n) => Math.max(0, Math.min(COORD_MAX, Number(n) || 0));
  const items = (r.items || []).filter((it) => inList('furniture', it?.id)).slice(0, HOME_MAX_ITEMS).map((it) => {
    const o = { id: it.id, x: coord(it.x), y: coord(it.y), flip: !!it.flip };
    if (typeof it.uid === 'string' && /^i[0-9]{1,4}$/.test(it.uid)) o.uid = it.uid;
    if (Number.isInteger(it.z) && it.z >= 0 && it.z <= 1000000) o.z = it.z;
    return o;
  });
  const out = { v: Number.isInteger(r.v) && r.v >= 1 && r.v <= 99 ? r.v : 1, bg: inList('rooms', r.bg) ? r.bg : 'bedroom', items };
  if (cleanSeat(r.seat) && items.some((it) => it.uid === r.seat)) out.seat = r.seat;
  return out;
}
/** A seat as the rules accept it (a piece uid), else null. */
const cleanSeat = (seat) => (typeof seat === 'string' && /^i[0-9]{1,4}$/.test(seat) ? seat : null);
const cleanHop = (n) => (Number.isInteger(n) && n >= 0 ? n % 1000000 : 0);
/** Owned shop ids -> {id: true}, known giftable ids only. */
export const cleanOwned = (ids) => Object.fromEntries((Array.isArray(ids) ? ids : []).filter((id) => inList('giftItems', id)).map((id) => [id, true]));
const clampInt = (v, hi) => Math.max(0, Math.min(hi, Math.round(Number(v) || 0)));
/** A daily record (engine/history.js) -> exactly the fields and ranges the rules accept. */
export function cleanRecord(date, rec) {
  const out = {
    date,
    wordsMastered: clampInt(rec?.wordsMastered, 100000),
    minutes: Math.max(0, Math.min(1440, Math.round((Number(rec?.minutes) || 0) * 100) / 100)),
    items: clampInt(rec?.items, 100000),
    firstTry: clampInt(rec?.firstTry, 100000),
    hints: clampInt(rec?.hints, 1000000),
  };
  if (Number.isInteger(rec?.stage) && rec.stage >= 0 && rec.stage <= STAGE_MAX) out.stage = rec.stage;
  for (const k of ['realAcc', 'nonsenseAcc']) if (Number.isFinite(rec?.[k])) out[k] = Math.max(0, Math.min(1, rec[k]));
  const hardest = (Array.isArray(rec?.hardest) ? rec.hardest : []).filter((id) => typeof id === 'string' && ITEM_ID_RE.test(id)).slice(0, 5);
  if (hardest.length) out.hardest = hardest;
  return out;
}

/** Several devices' copies of one girl's day -> one record for the parent: counts add up, stage and words take the max. */
export function mergeDay(copies) {
  const list = Object.values(copies || {}).filter(Boolean);
  if (!list.length) return null;
  const sum = (k) => list.reduce((a, r) => a + (Number(r[k]) || 0), 0);
  const max = (k) => (list.some((r) => Number.isFinite(r[k])) ? Math.max(...list.filter((r) => Number.isFinite(r[k])).map((r) => r[k])) : null);
  const acc = (k) => {
    const w = list.filter((r) => Number.isFinite(r[k]));
    const n = w.reduce((a, r) => a + (r.items || 1), 0);
    return w.length ? Math.round((w.reduce((a, r) => a + r[k] * (r.items || 1), 0) / n) * 1000) / 1000 : null;
  };
  return {
    date: list[0].date, stage: max('stage'), wordsMastered: max('wordsMastered') ?? 0, minutes: Math.round(sum('minutes') * 100) / 100,
    items: sum('items'), firstTry: sum('firstTry'), hints: sum('hints'), realAcc: acc('realAcc'), nonsenseAcc: acc('nonsenseAcc'),
    hardest: [...new Set(list.flatMap((r) => r.hardest || []))].slice(0, 5), devices: list.length,
  };
}

const isDenied = (e) => /permission[_ ]denied/i.test(String(e?.code || e?.message || e));
const withTimeout = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`timeout: ${what}`)), ms))]);

/**
 * One live client. The app uses getLive() (the real project, or the local emulator in dev when VITE_LIVE_EMULATOR is
 * set). Tests make several, each with its own app name (= its own anonymous uid, like a separate tablet).
 *   opts.config     Firebase web config            opts.emulator  {host, dbPort, authPort} or null
 *   opts.local      lib/live-local.js createLocal() for this device (default: the app's own localStorage)
 *   opts.appName    Firebase app name (default '[DEFAULT]')
 */
export function createLive({ config = firebaseConfig, emulator = null, local = appLocal, appName } = {}) {
  const app = initializeApp(config, appName);
  const auth = getAuth(app);
  const db = getDatabase(app);
  if (emulator) {
    connectAuthEmulator(auth, `http://${emulator.host}:${emulator.authPort}`, { disableWarnings: true });
    connectDatabaseEmulator(db, emulator.host, emulator.dbPort);
  }
  // The database connects only once this device has its uid (goLive, from uid() or a uid kept from before). The SDK
  // fetches the auth token as it opens a connection. A fetch begun before the first anonymous sign-in answers "no
  // user", can land after the sign-in's own token update and overwrite it, and the connection then never signs in:
  // the join's write goes out anonymous and is refused as if the code were wrong (@firebase/database 1.1.7 and 1.1.8,
  // PersistentConnection.establishConnection_). Without a uid a device can read and write nothing here anyway.
  goOffline(db);
  let started = false;
  const goLive = () => {
    if (started) return;
    started = true;
    goOnline(db);
  };
  auth.authStateReady().then(() => auth.currentUser && goLive(), () => {});

  // ---- connection and status ---------------------------------------------------------------------------------------
  let connected = false;
  let offset = 0; // server clock - local clock
  const statusSubs = new Set();
  const serverNow = () => nowMs() + offset;
  const status = () => {
    const s = local.state();
    return { joined: !!s, role: s?.role ?? null, connected, uid: auth.currentUser?.uid ?? null, kids: s?.kids ?? {} };
  };
  const emit = () => statusSubs.forEach((cb) => cb(status()));
  const onConnected = new Set();
  onValue(ref(db, '.info/connected'), (snap) => {
    connected = !!snap.val();
    emit();
    if (connected) onConnected.forEach((fn) => fn());
  });
  onValue(ref(db, '.info/serverTimeOffset'), (snap) => {
    offset = Number(snap.val()) || 0;
  });
  const waitConnected = (ms = CONNECT_WAIT_MS) =>
    connected
      ? Promise.resolve(true)
      : new Promise((resolve) => {
          const done = (v) => {
            onConnected.delete(on);
            clearTimeout(timer);
            resolve(v);
          };
          const on = () => done(true);
          const timer = setTimeout(() => done(false), ms);
          onConnected.add(on);
        });

  let authing = null;
  async function uid() {
    await auth.authStateReady();
    if (!auth.currentUser) {
      authing ||= signInAnonymously(auth).finally(() => (authing = null));
      await authing;
    }
    goLive(); // after the sign-in, so the connection's token fetch finds her (see goLive)
    return auth.currentUser.uid;
  }

  const fam = (path = '') => {
    const s = local.state();
    if (!s) throw new Error('live: this device has not joined a family');
    return ref(db, `families/${s.fid}${path ? '/' + path : ''}`);
  };

  // ---- joining -----------------------------------------------------------------------------------------------------
  async function createFamily({ role = 'kid' } = {}) {
    if (role !== 'kid' && role !== 'parent') throw new TypeError('createFamily: role is kid or parent');
    const me = await uid();
    if (!(await waitConnected())) throw new Error('offline');
    const familyCode = newCode();
    const parentCode = newCode();
    const fid = await familyIdFor(familyCode);
    const pk = await parentKeyFor(fid, parentCode);
    const device = role === 'parent' ? { role, pk, t: serverTimestamp() } : { role, t: serverTimestamp() };
    await update(ref(db, `families/${fid}`), { meta: { v: 1, by: me, t: serverTimestamp() }, [`pkeys/${pk}`]: true, [`devices/${me}`]: device });
    local.save({ fid, role, code: familyCode, kids: {} });
    emit();
    return { familyCode, parentCode };
  }

  async function joinFamily(code, { parentCode } = {}) {
    const fid = await familyIdFor(code);
    if (!fid) return { ok: false, reason: 'bad-code' };
    if (parentCode != null && !formatCode(parentCode)) return { ok: false, reason: 'bad-code' };
    const me = await uid();
    if (!(await waitConnected())) return { ok: false, reason: 'offline' };
    const dev = ref(db, `families/${fid}/devices/${me}`);
    const before = local.state();
    const kids = before?.fid === fid && before.role === 'kid' ? before.kids : {};
    try {
      // A wrong code is refused here: its fid has no family, so the rules allow no write and nothing is created.
      await set(dev, { role: 'kid', t: serverTimestamp(), ...(Object.keys(kids).length ? { kids: Object.fromEntries(Object.values(kids).map((k) => [k, true])) } : {}) });
    } catch (e) {
      if (isDenied(e)) return { ok: false, reason: 'wrong-code' };
      throw e;
    }
    let role = 'kid';
    if (parentCode != null) {
      try {
        await set(dev, { role: 'parent', pk: await parentKeyFor(fid, parentCode), t: serverTimestamp() });
        role = 'parent';
      } catch (e) {
        await remove(dev).catch(() => {});
        if (isDenied(e)) return { ok: false, reason: 'wrong-parent-code' };
        throw e;
      }
    }
    local.save({ fid, role, code: formatCode(code), kids: role === 'kid' ? kids : {} });
    emit();
    return { ok: true, role };
  }

  /** A parent device makes a new parent code (for another grown-up's device); the old ones keep working. */
  async function addParentCode() {
    const s = local.state();
    if (s?.role !== 'parent') throw new Error('live: only a parent device can add a parent code');
    const parentCode = newCode();
    await set(fam(`pkeys/${await parentKeyFor(s.fid, parentCode)}`), true);
    return { parentCode };
  }

  async function leaveFamily() {
    const s = local.state();
    if (!s) return;
    await presence.leave();
    try {
      if (connected) await withTimeout(remove(ref(db, `families/${s.fid}/devices/${await uid()}`)), 5000, 'leave');
    } finally {
      local.clear();
      emit();
    }
  }

  // ---- girls -------------------------------------------------------------------------------------------------------
  async function publishKid({ profileId, nick, recipe, kidId, owned }) {
    const s = local.state();
    if (!s) throw new Error('live: not joined');
    if (s.role !== 'kid') throw new Error('live: a parent device holds no girls');
    if (kidId != null && !KID_RE.test(kidId)) throw new TypeError('publishKid: bad kidId');
    const id = kidId || s.kids[profileId] || newKidId();
    const me = await uid();
    // field by field, so a publish never wipes what it does not carry (her owned list when `owned` is not given)
    const kid = { [`kids/${id}/nick`]: cleanNick(nick), [`kids/${id}/recipe`]: cleanRecipe(recipe), [`kids/${id}/t`]: serverTimestamp() };
    if (owned) kid[`kids/${id}/owned`] = cleanOwned(owned);
    await update(fam(), { [`devices/${me}/kids/${id}`]: true, ...kid });
    const now = local.state();
    local.save({ ...now, kids: { ...Object.fromEntries(Object.entries(now.kids).filter(([, k]) => k !== id)), [profileId]: id } });
    emit();
    return id;
  }
  /** Stops syncing a local profile (the family keeps her entry; another device may still play as her). */
  async function unlinkKid(profileId) {
    const s = local.state();
    const id = s?.kids?.[profileId];
    if (!id) return;
    const kids = { ...s.kids };
    delete kids[profileId];
    local.save({ ...s, kids });
    if (!Object.values(kids).includes(id)) await remove(fam(`devices/${await uid()}/kids/${id}`)).catch(() => {});
    emit();
  }

  /** Her owned shop pieces for her sister's gift list; a known id only, so the rules never refuse the write. */
  async function publishOwned(kidId, ids) {
    await set(fam(`kids/${kidId}/owned`), cleanOwned(ids));
  }

  const listen = (r, cb, map = (v) => v) => onValue(r, (snap) => cb(map(snap.val())), (err) => cb(null, err));
  /**
   * Removes nodes and cancels this device's onDisconnect removes on them, all in one go: a tablet put away now may be
   * frozen before a second round trip. The removes go first. A line that drops in the middle leaves the server with only
   * the start of the batch (the emulator drops what is queued behind a cancel when the socket closes), and with this order
   * every start ends with the nodes gone: removed by the write, or by a handler not cancelled yet. Cancels first could
   * leave a node behind (a knock with its pass, a match, her presence) with nothing left to remove it.
   * Only the removes are awaited (a remove cut off by a drop is sent again on reconnect and answered then). A cancel cut
   * off is never answered, because the SDK forgets the requests in flight when the line drops, and that drop has run
   * the handler anyway.
   */
  const removeThenDisarm = (removes, disarms) => {
    const removed = Promise.all(removes.map((r) => remove(r).catch(() => {})));
    for (const r of disarms) onDisconnect(r).cancel().catch(() => {});
    return removed;
  };
  const kids = {
    subscribe: (cb) => listen(fam('kids'), cb, (v) => Object.fromEntries(Object.entries(v || {}).map(([k, x]) => [k, { nick: x.nick, recipe: normalizeRecipeV2(x.recipe), owned: Object.keys(x.owned || {}) }]))),
  };
  const homes = {
    publish: async (kidId, room) => set(fam(`homes/${kidId}`), { ...cleanRoom(room), t: serverTimestamp() }),
    /** cb({v, bg, items:[...]}) or null; the caller passes it through lib/room.js normalizeRoom (which knows versions). */
    subscribe: (kidId, cb) => listen(fam(`homes/${kidId}`), cb, (v) => (v ? { v: v.v, bg: v.bg, items: Object.values(v.items || {}), seat: v.seat ?? null } : null)),
  };

  // ---- presence ----------------------------------------------------------------------------------------------------
  const presence = (() => {
    let cur = null; // { r, state, beat, pending, lastSent, timer }
    const arm = async () => {
      if (!cur) return;
      const c = cur;
      await onDisconnect(c.r).remove();
      if (cur === c) await set(c.r, { ...c.state, t: serverTimestamp() });
    };
    onConnected.add(() => cur && arm().catch(() => {})); // the server removed her when the line dropped: put her back
    const flush = () => {
      if (!cur) return;
      cur.timer = null;
      cur.lastSent = nowMs();
      const { x, y, expr, recipe, seat, hop } = cur.state;
      const patch = { x, y, expr, seat, hop, t: serverTimestamp() }; // seat null removes it: she stands
      if (cur.lookChanged) patch.recipe = recipe; // the look rides along only when it changed (about half of each write)
      cur.lookChanged = false;
      update(cur.r, patch).catch(() => {});
    };
    const api = {
      async enter(roomKidId, { kidId, x = 1500, y = 560, expr = 'happy', recipe, seat = null, hop = 0 }) {
        await api.leave();
        const state = { x: clampX(x), y: clampY(y), expr: inList('faces', expr) ? expr : 'happy', recipe: cleanRecipe(recipe), seat: cleanSeat(seat), hop: cleanHop(hop) };
        cur = { r: fam(`presence/${roomKidId}/${kidId}`), room: roomKidId, kidId, state, lastSent: 0, timer: null };
        cur.beat = setInterval(() => cur && update(cur.r, { t: serverTimestamp() }).catch(() => {}), HEARTBEAT_MS);
        await arm();
      },
      /** Where she is now (room, kid id), or null. */
      where: () => (cur ? { room: cur.room, kidId: cur.kidId } : null),
      move({ x, y, expr, recipe, seat, hop } = {}) {
        if (!cur) return;
        if (seat !== undefined) cur.state.seat = cleanSeat(seat);
        if (hop !== undefined) cur.state.hop = cleanHop(hop);
        if (x != null) cur.state.x = clampX(x);
        if (y != null) cur.state.y = clampY(y);
        if (inList('faces', expr)) cur.state.expr = expr;
        if (recipe) {
          cur.state.recipe = cleanRecipe(recipe);
          cur.lookChanged = true;
        }
        if (cur.timer) return;
        const wait = MOVE_EVERY_MS - (nowMs() - cur.lastSent);
        if (wait <= 0) flush();
        else cur.timer = setTimeout(flush, wait);
      },
      async leave() {
        if (!cur) return;
        const c = cur;
        cur = null;
        clearInterval(c.beat);
        clearTimeout(c.timer);
        await removeThenDisarm([c.r], [c.r]); // T5.2, "is she home"
      },
      subscribe(roomKidId, cb) {
        let last = {};
        const fresh = () => Object.fromEntries(Object.entries(last).filter(([, p]) => p && serverNow() - (p.t || 0) < PRESENCE_STALE_MS));
        const off = onValue(fam(`presence/${roomKidId}`), (snap) => {
          last = snap.val() || {};
          cb(fresh());
        }, (err) => cb({}, err));
        const tick = setInterval(() => cb(fresh()), 15000);
        return () => {
          off();
          clearInterval(tick);
        };
      },
    };
    return api;
  })();
  // ---- knocks: a visit starts with a knock and the host's "come in" -----------------------------------------------------
  // knocks/{host}/{guest} = {t, ans?}. The guest arms onDisconnect on her knock as she knocks, the host on the pass and on
  // the guest's presence as she lets her in, so a tablet that closes or drops its line leaves nothing behind.
  const knocks = {
    async knock(hostKid, guestKid) {
      const r = fam(`knocks/${hostKid}/${guestKid}`);
      await remove(r).catch(() => {}); // an old answered knock (a "not now") must go before a new one
      await onDisconnect(r).remove();
      await set(r, { t: serverTimestamp() });
    },
    watch: (hostKid, guestKid, cb) => listen(fam(`knocks/${hostKid}/${guestKid}`), cb),
    subscribe: (hostKid, cb) => listen(fam(`knocks/${hostKid}`), cb, (v) => v || {}),
    async answer(hostKid, guestKid, ans) {
      if (ans !== 'in' && ans !== 'no') throw new TypeError('knocks.answer: in | no');
      if (ans === 'in') {
        await onDisconnect(fam(`knocks/${hostKid}/${guestKid}`)).remove();
        await onDisconnect(fam(`presence/${hostKid}/${guestKid}`)).remove();
      }
      await set(fam(`knocks/${hostKid}/${guestKid}/ans`), ans);
    },
    async end(hostKid, guestKid) {
      const k = fam(`knocks/${hostKid}/${guestKid}`);
      const p = fam(`presence/${hostKid}/${guestKid}`);
      const s = local.state();
      // the host sees her guest out (the guest's own leave() removes it too; whichever comes first)
      const host = !!s && Object.values(s.kids).includes(hostKid);
      await removeThenDisarm(host ? [k, p] : [k], [k, p]); // a knock left behind would keep her pass
    },
  };

  // ---- matches: a word game with her sister, carried move by move (T5.4d) -----------------------------------------------
  // matches/{host}/{guest} = {game, t, ans?, moves?}. Both sides arm onDisconnect on the whole match, so a tablet that closes
  // or drops its line ends it for both, and a move sent again after that finds no match and is refused.
  const matches = {
    async ask(hostKid, guestKid, game) {
      const r = fam(`matches/${hostKid}/${guestKid}`);
      await remove(r).catch(() => {}); // what a crash or a "not now" left
      await onDisconnect(r).remove();
      await set(r, { game, t: serverTimestamp() });
    },
    watch: (hostKid, guestKid, cb) => listen(fam(`matches/${hostKid}/${guestKid}`), cb, (v) => v && { game: v.game, t: v.t, ans: v.ans, moves: (listFrom(v.moves) ?? []).map((m) => moveFrom(v.game, m)) }),
    async answer(hostKid, guestKid, ans) {
      if (ans !== 'in' && ans !== 'no') throw new TypeError('matches.answer: in | no');
      const r = fam(`matches/${hostKid}/${guestKid}`);
      if (ans === 'in') await onDisconnect(r).remove();
      await set(fam(`matches/${hostKid}/${guestKid}/ans`), ans);
    },
    send: (hostKid, guestKid, move) => set(fam(`matches/${hostKid}/${guestKid}/moves/${move.n}`), move),
    async end(hostKid, guestKid) {
      const r = fam(`matches/${hostKid}/${guestKid}`);
      await removeThenDisarm([r], [r]);
    },
  };

  // Room units (lib/room.js); rounded to 0.01 so a normalised 0..3 layout keeps its precision.
  const clampX = (x) => Math.max(0, Math.min(COORD_MAX, Math.round((Number(x) || 0) * 100) / 100));
  const clampY = clampX;

  // ---- gifts and messages ------------------------------------------------------------------------------------------
  async function sendGift(fromKid, toKid, itemId) {
    if (!inList('giftItems', itemId)) throw new TypeError(`sendGift: unknown item ${itemId}`);
    return (await push(fam(`gifts/${toKid}`), { from: fromKid, itemId, ts: serverTimestamp() })).key;
  }
  async function sendMsg(fromKid, toKid, { phraseId, stickerId } = {}) {
    const m = { from: fromKid, ts: serverTimestamp() };
    if (phraseId != null) {
      if (!inList('phrases', phraseId)) throw new TypeError(`sendMsg: unknown phrase ${phraseId}`);
      m.phraseId = phraseId;
    }
    if (stickerId != null) {
      if (!inList('stickers', stickerId)) throw new TypeError(`sendMsg: unknown sticker ${stickerId}`);
      m.stickerId = stickerId;
    }
    if (!m.phraseId && !m.stickerId) throw new TypeError('sendMsg: a phrase or a sticker');
    return (await push(fam(`msgs/${toKid}`), m)).key;
  }
  /** Deletes her messages older than 60 days (the free plan has no server jobs, so the recipient's device does it). */
  async function pruneMsgs(kidId) {
    const old = await get(query(fam(`msgs/${kidId}`), orderByChild('ts'), endAt(serverNow() - MSG_RETENTION_MS)));
    const del = {};
    old.forEach((c) => {
      del[c.key] = null;
    });
    if (Object.keys(del).length) await update(fam(`msgs/${kidId}`), del);
    return Object.keys(del).length;
  }
  function inbox(kidId, cb) {
    const box = { msgs: [], gifts: [] };
    const list = (v) => Object.entries(v || {}).map(([id, x]) => ({ id, ...x })).sort((a, b) => a.ts - b.ts);
    let pruned = false;
    const offM = onValue(fam(`msgs/${kidId}`), (snap) => {
      box.msgs = list(snap.val()).filter((m) => serverNow() - m.ts < MSG_RETENTION_MS);
      cb({ ...box });
      if (!pruned) {
        pruned = true;
        pruneMsgs(kidId).catch(() => {});
      }
    }, (err) => cb({ ...box }, err));
    const offG = onValue(fam(`gifts/${kidId}`), (snap) => {
      box.gifts = list(snap.val());
      cb({ ...box });
    }, (err) => cb({ ...box }, err));
    return () => {
      offM();
      offG();
    };
  }
  const removeMsg = (kidId, id) => remove(fam(`msgs/${kidId}/${id}`));
  /** The app grants the item locally first (lib/shop.js grant), then calls this so no other device opens it again. */
  const claimGift = (kidId, id) => remove(fam(`gifts/${kidId}/${id}`));

  // ---- progress ----------------------------------------------------------------------------------------------------
  let flushing = null;
  const progress = {
    /** Queues the day locally (survives a reload), then sends what is queued if the line is up. */
    push(kidId, date, record) {
      local.outboxPut(kidId, date, cleanRecord(date, record));
      return progress.flush();
    },
    /** Sends every queued day; each leaves the queue only when the server confirmed it. */
    flush() {
      if (flushing) return flushing;
      if (!connected || !local.state()) return Promise.resolve(0);
      flushing = (async () => {
        const me = await uid();
        let n = 0;
        for (const [key, rec] of Object.entries(local.outbox())) {
          const [kidId, date] = key.split('|');
          try {
            await withTimeout(set(fam(`progress/${kidId}/${date}/${me}`), rec), 15000, 'progress');
            local.outboxDone(kidId, date, rec);
            n++;
          } catch (e) {
            if (isDenied(e)) local.outboxDone(kidId, date, rec); // she is no longer this device's: never retry
            else break;
          }
        }
        return n;
      })().finally(() => (flushing = null));
      return flushing;
    },
    pending: () => Object.keys(local.outbox()).length,
    readAll(cb) {
      return onValue(fam('progress'), (snap) => {
        const v = snap.val() || {};
        cb(Object.fromEntries(Object.entries(v).map(([kidId, days]) => [kidId, Object.fromEntries(Object.entries(days || {}).map(([d, copies]) => [d, mergeDay(copies)]))])));
      }, (err) => cb(null, err));
    },
  };
  onConnected.add(() => progress.flush().catch(() => {}));

  // ---- one sync pass for everything this device owns -----------------------------------------------------------------
  async function syncDevice({ days = 7 } = {}) {
    const s = local.state();
    if (!s || s.role !== 'kid') return progress.flush();
    const st = local.store;
    const profiles = st.get('profiles', []) || [];
    for (const [profileId, kidId] of Object.entries(s.kids)) {
      const p = profiles.find((x) => x && x.id === profileId);
      if (!p) continue;
      const ps = st.profileStore(profileId);
      const h = createHistory({ storage: ps });
      for (const date of h.dates().slice(-days)) local.outboxPut(kidId, date, cleanRecord(date, h.toSyncPayload(date)));
      if (!connected) continue;
      await publishKid({ profileId, nick: p.name, recipe: ps.get('recipe', null), kidId, owned: ownedIds(ps) });
      await homes.publish(kidId, ps.get('room', null));
      await pruneMsgs(kidId).catch(() => {});
    }
    return progress.flush();
  }

  return {
    app, db, auth, uid, serverNow,
    status, onStatus: (cb) => (statusSubs.add(cb), cb(status()), () => statusSubs.delete(cb)),
    createFamily, joinFamily, addParentCode, leaveFamily,
    publishKid, publishOwned, unlinkKid, kids, homes, presence, knocks, matches,
    sendGift, sendMsg, inbox, removeMsg, claimGift, pruneMsgs,
    progress, syncDevice,
    /** Tests and the offline drill: drop and restore this client's connection. */
    goOffline: () => goOffline(db), goOnline: () => goOnline(db),
  };
}

const EMU_PROJECT = 'demo-word-sparkle';
let instance = null;
/** The app's live client. In `npm run dev` with VITE_LIVE_EMULATOR=127.0.0.1 it talks to the local emulator instead. */
export function getLive() {
  if (instance) return instance;
  const host = import.meta.env.DEV ? import.meta.env.VITE_LIVE_EMULATOR : null;
  instance = host
    ? createLive({
        config: { apiKey: 'demo-key', projectId: EMU_PROJECT, authDomain: `${EMU_PROJECT}.firebaseapp.com`, databaseURL: `https://${EMU_PROJECT}-default-rtdb.firebaseio.com` },
        emulator: { host, dbPort: 9000, authPort: 9099 },
      })
    : createLive();
  return instance;
}
