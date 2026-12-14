// Live play, the part that lives in the main bundle (PLAN T5.1, app/docs/live.md). Tiny on purpose: it only knows
// whether this device has joined a family and keeps the local queue, so the Firebase SDK (lib/live.js, a lazy chunk)
// is never downloaded on a device that has not joined. The game never waits for any of this: no family, no network
// or a failing server all leave play exactly as it is.
//
// Local keys (lib/store.js, device-wide, never synced):
//   ws:live         {v:1, fid, role:'kid'|'parent', code, kids:{profileId: kidId}}   code = the family code, shown
//                   again only in the parent area (behind the PIN) so a grown-up can add another device
//   ws:live-outbox  {"<kidId>|<date>": record}   daily records waiting for a server copy (lib/live.js progress.push)
import { store } from './store.js';

const KEY = 'live';
const OUTBOX = 'live-outbox';

/** The local live state over any store (lib/store.js createStore); the app uses the one below, tests their own. */
export function createLocal(st) {
  const state = () => {
    const s = st.get(KEY, null);
    if (!s || s.v !== 1 || typeof s.fid !== 'string' || (s.role !== 'kid' && s.role !== 'parent')) return null;
    return { ...s, kids: s.kids && typeof s.kids === 'object' ? { ...s.kids } : {} };
  };
  const outbox = () => {
    const o = st.get(OUTBOX, {});
    return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
  };
  return {
    store: st,
    state,
    joined: () => !!state(),
    save: (s) => st.set(KEY, { v: 1, fid: s.fid, role: s.role, code: s.code ?? null, kids: s.kids || {} }),
    clear: () => {
      st.remove(KEY);
      st.remove(OUTBOX);
    },
    /** The family kidId linked to a local profile on this device, or null. */
    kidIdOf: (profileId) => state()?.kids?.[profileId] ?? null,
    /** The local profile linked to a family kidId on this device, or null. */
    profileOfKid: (kidId) => Object.entries(state()?.kids || {}).find(([, k]) => k === kidId)?.[0] ?? null,
    outbox,
    outboxPut: (kidId, date, record) => st.set(OUTBOX, { ...outbox(), [`${kidId}|${date}`]: record }),
    /** Drops an entry once the server has it, unless a newer record replaced it meanwhile. */
    outboxDone(kidId, date, record) {
      const o = outbox();
      const k = `${kidId}|${date}`;
      if (k in o && JSON.stringify(o[k]) === JSON.stringify(record)) {
        delete o[k];
        st.set(OUTBOX, o);
      }
    },
  };
}

export const local = createLocal(store);
export const liveState = local.state;
export const isJoined = local.joined;
export const kidIdOf = local.kidIdOf;

// ---- loading the chunk ---------------------------------------------------------------------------------------------
let chunk = null;
/** The live module (lib/live.js), loaded on first use. Rejects when offline and the chunk is not cached yet. */
export const loadLive = () =>
  (chunk ||= import('./live.js').catch((e) => {
    chunk = null;
    throw e;
  }));

const SYNC_EVERY_MS = 5 * 60 * 1000;
let started = false;

/**
 * Called once at app start. On a joined device: after the first screen has drawn, loads the live module and keeps the
 * server copy fresh (each linked girl's nickname, look, home and last 7 days of records, plus anything queued), every
 * 5 minutes, when the network comes back and when the tablet is put away. Does nothing on a device that has not joined.
 */
export function startLiveSync({ delayMs = 3000 } = {}) {
  if (started || typeof window === 'undefined') return;
  started = true;
  let busy = false;
  const run = async () => {
    if (busy || !isJoined()) return;
    busy = true;
    try {
      await (await loadLive()).getLive().syncDevice();
    } catch {
      /* offline or the server refused: the outbox keeps everything for the next run */
    } finally {
      busy = false;
    }
  };
  setTimeout(run, delayMs);
  setInterval(run, SYNC_EVERY_MS);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && run());
  window.addEventListener('online', run);
}
