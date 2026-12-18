// Versioned JSON storage in localStorage. Every key starts with `ws:`:
//   ws:v                    schema version (number), moved forward by MIGRATIONS
//   ws:profiles             [{id, name, created}]              (lib/profiles.js)
//   ws:settings             {dailyLimitMin}                      (lib/settings.js)
//   ws:pin, ws:pin-lock     parent PIN hash and wrong-try lockout (lib/pin.js)
//   ws:profile:<id>:<key>   one girl's own data: recipe, time, sparkles, and later the engine's history/learner state
// Every read and write is guarded: private mode, a full quota or blocked storage must never crash the game; it then
// runs from memory for the visit. Values are JSON; an unparsable value reads as the fallback.
import { israelDate } from '../engine/days.js';

const PREFIX = 'ws:';
export const SCHEMA_VERSION = 3;
const TOP_STAGE = 11; // the last stage in content/stages.json (store.test.js checks it)

/**
 * Migrations: MIGRATIONS[n] upgrades data at version n-1 to version n. Each gets the store and runs once, in order.
 * Version 0 is "nothing stored yet or a pre-versioning build"; there is no older data to convert, so 1 only stamps.
 * Add the next one as `4: (s) => { ... }` and bump SCHEMA_VERSION.
 */
export const MIGRATIONS = {
  1: () => {},
  // 2026-12-16: reading was too easy. Every girl who already has a level moves up one stage, once, with a fresh level
  // window; her words, reviews and sparkles stay. Players added later start from the Muddler's test, with no lift.
  2: (s) => {
    for (const k of s.keys()) {
      if (!/^profile:[^:]+:learner$/.test(k)) continue;
      const l = s.get(k);
      if (l?.v !== 1 || !Number.isInteger(l.stage) || l.stage >= TOP_STAGE) continue;
      const to = l.stage + 1;
      s.set(k, { ...l, stage: to, recent: [], lastPassage: null, levelUps: [...(l.levelUps ?? []), { date: israelDate(Date.now()), to }] });
    }
  },
  // 2026-12-18: still too easy. Every girl who already has a level gets the garden gates once (engine/challenge.js), the
  // next time she taps Play in her room. Players added later start from the Muddler's test and never get it.
  3: (s) => {
    for (const k of s.keys()) {
      const id = /^profile:([^:]+):learner$/.exec(k)?.[1];
      if (id && s.get(k)?.v === 1) s.profileStore(id).set('challenge', { v: 1, state: 'waiting' });
    }
  },
};

/** A store over any Storage-like backend ({getItem, setItem, removeItem, key, length}); tests pass a fake. */
export function createStore(backend) {
  const mem = new Map(); // fallback copy when the backend throws or is missing
  const raw = {
    get(k) {
      try {
        const v = backend.getItem(PREFIX + k);
        return v === null && mem.has(k) ? mem.get(k) : v;
      } catch {
        return mem.has(k) ? mem.get(k) : null;
      }
    },
    set(k, v) {
      mem.set(k, v);
      try {
        backend.setItem(PREFIX + k, v);
      } catch {
        /* memory only */
      }
    },
    del(k) {
      mem.delete(k);
      try {
        backend.removeItem(PREFIX + k);
      } catch {
        /* ignore */
      }
    },
    keys() {
      const out = new Set(mem.keys());
      try {
        for (let i = 0; i < backend.length; i++) {
          const k = backend.key(i);
          if (k && k.startsWith(PREFIX)) out.add(k.slice(PREFIX.length));
        }
      } catch {
        /* memory keys only */
      }
      return [...out];
    },
  };

  const get = (key, fallback = null) => {
    const v = raw.get(key);
    if (v == null) return fallback;
    try {
      const parsed = JSON.parse(v);
      return parsed ?? fallback;
    } catch {
      return fallback;
    }
  };
  const set = (key, value) => raw.set(key, JSON.stringify(value));
  const remove = (key) => raw.del(key);
  /** Read-modify-write: fn(current ?? fallback) returns the new value, which is stored and returned. */
  const update = (key, fn, fallback = null) => {
    const next = fn(get(key, fallback));
    set(key, next);
    return next;
  };

  const profileKey = (id, key) => `profile:${id}:${key}`;
  /** One girl's scoped store: the same get/set/update/remove, under ws:profile:<id>:<key>. */
  const profileStore = (id) => ({
    get: (key, fallback) => get(profileKey(id, key), fallback),
    set: (key, value) => set(profileKey(id, key), value),
    update: (key, fn, fallback) => update(profileKey(id, key), fn, fallback),
    remove: (key) => remove(profileKey(id, key)),
  });
  /** Deletes every ws:profile:<id>:* key (used when a player is deleted). */
  const removeProfileData = (id) => {
    const p = `profile:${id}:`;
    for (const k of raw.keys()) if (k.startsWith(p)) raw.del(k);
  };

  /** Runs every migration above the stored version, in order, then stamps the version. Returns the new version. */
  const migrate = (migrations = MIGRATIONS, target = SCHEMA_VERSION) => {
    let v = Number(get('v', 0)) || 0;
    while (v < target) {
      v += 1;
      migrations[v]?.(api);
      set('v', v);
    }
    return v;
  };

  const api = { get, set, update, remove, profileStore, removeProfileData, migrate, keys: raw.keys };
  return api;
}

const memoryBackend = () => {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
};

function defaultBackend() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {
    /* access denied */
  }
  return memoryBackend();
}

// The app's one store. Import these names; never touch localStorage directly.
export const store = createStore(defaultBackend());
export const { get, set, update, remove, profileStore, removeProfileData, migrate } = store;
export { memoryBackend };

/** Asks the browser once to keep our storage (so the tablet never evicts progress). Safe to call on every start. */
export async function requestPersist() {
  if (get('persist-asked', false)) return;
  set('persist-asked', true);
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    /* not supported */
  }
}
