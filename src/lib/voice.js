// The recorded voice (clips made by art/pipeline/voice_gen.mjs, files in public/voice/<hash>.mp3).
//
//   clipsFor(text, { speaker, clip }) -> [url, ...] | null   which clip(s) say this line; null = use the device voice
//   playClips(urls) -> Promise<'done' | 'stopped' | 'failed'>   plays them in a row through the shared AudioContext
//   stopClip()                                                 cuts the one playing (hush)
//   preloadVoice(texts)  preloadItem(item)                     fetch + decode ahead, so a tap answers at once
//
// Lookup (index = lib/voice-index.json, { key: { speaker: hash } }, keys from lib/voice-key.js):
//   1. `clip` (a grapheme sound, "g:sh") when given;
//   2. the whole line, the asked speaker first, then narrator, unicorn, muddler, letters;
//   3. one word: its word key ("Dog," -> "w:dog");
//   4. a composed line ("Read it. Now make mat!", a joke's meaning + its explanation): the longest recorded lines
//      that cover it from the start, word boundary by word boundary. Single words never compose a sentence (a
//      sentence read as a row of word clips sounds robotic), so an unrecorded sentence stays on the device voice.
// Every miss is remembered (voiceStats) for the coverage QA.
import INDEX from './voice-index.json';
import { voiceKey, wordKey } from './voice-key.js';
import { audioContext } from './audioCtx.js';
import { getSettings } from './settings.js';

const BASE = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/';
const ORDER = ['narrator', 'unicorn', 'muddler', 'letters'];
const LINES = INDEX.lines || {};
const GAP_S = 0.12; // between the pieces of a composed line
const LOAD_TIMEOUT_MS = 6000;
const FETCH_TRY_MS = 2500; // one try at a file; a request that stalls is dropped and asked for once more

const stats = { clips: 0, device: 0, misses: new Map() };
const urlOf = (hash) => `${BASE}voice/${hash}.mp3`;

/** The parent's "Voice: recorded / device" switch (settings.voice). */
export const recordedVoiceOn = () => getSettings().voice !== 'device';

function hashFor(key, speaker) {
  const row = key && LINES[key];
  if (!row) return null;
  if (speaker && row[speaker]) return row[speaker];
  for (const s of ORDER) if (row[s]) return row[s];
  return null;
}

/** The url(s) that say `text`, or null. */
export function clipsFor(text, { speaker, clip } = {}) {
  if (clip) {
    const h = hashFor(clip, 'letters');
    if (h) return [urlOf(h)];
  }
  const t = String(text ?? '').trim();
  if (!t) return null;
  const whole = hashFor(voiceKey(t), speaker);
  if (whole) return [urlOf(whole)];
  const toks = t.split(/\s+/);
  if (toks.length === 1) {
    const w = wordKey(t) && hashFor(`w:${wordKey(t)}`, speaker);
    return w ? [urlOf(w)] : null;
  }
  const out = [];
  for (let i = 0; i < toks.length;) {
    let found = 0;
    for (let j = toks.length; j > i; j--) {
      const h = hashFor(voiceKey(toks.slice(i, j).join(' ')), speaker);
      if (h) {
        out.push(urlOf(h));
        found = j;
        break;
      }
    }
    if (!found) return null;
    i = found;
  }
  return out;
}

/** Counts what was said and remembers what was not recorded (tests, coverage QA via window.__voice). */
export function noteSaid(text, recorded) {
  if (recorded) stats.clips++;
  else {
    stats.device++;
    const k = String(text ?? '').trim();
    if (k) stats.misses.set(k, (stats.misses.get(k) ?? 0) + 1);
  }
}
export const voiceStats = () => ({ clips: stats.clips, device: stats.device, misses: [...stats.misses.keys()] });
if (typeof window !== 'undefined') window.__voice = { stats: voiceStats, clipsFor };

// ---- decode cache ----------------------------------------------------------------------------------------------------

// Two caches: the small encoded files (a few KB each) and a short list of decoded buffers (a decoded second of
// audio is ~190 KB, so only the most recent few stay decoded; the rest decode again in a few ms when played).
const bytes = new Map(); // url -> Promise<ArrayBuffer>
const decoded = new Map(); // url -> Promise<AudioBuffer>
const BYTES_MAX = 600;
const DECODED_MAX = 40;

function remember(map, key, p, max) {
  map.delete(key);
  map.set(key, p); // most recently used goes last
  p.catch(() => map.delete(key));
  while (map.size > max) map.delete(map.keys().next().value);
  return p;
}

function fetchBytes(url) {
  const have = bytes.get(url);
  if (have) return remember(bytes, url, have, BYTES_MAX);
  return remember(bytes, url, fetchOnce(url).catch(() => fetchOnce(url)), BYTES_MAX);
}

// A stalled request never settles by itself. Kept in the cache it would mute its line until the app is reopened (a
// letter question with no sound, 2026-12-16), so each try has a limit and a failed file is forgotten (remember).
function fetchOnce(url) {
  const stop = new AbortController();
  return withTimeout(fetch(url, { signal: stop.signal }).then((r) => {
    if (!r.ok) throw new Error(`voice ${r.status}`);
    return r.arrayBuffer();
  }), FETCH_TRY_MS).catch((e) => {
    stop.abort();
    throw e;
  });
}

function load(url, ctx) {
  const have = decoded.get(url);
  if (have) return remember(decoded, url, have, DECODED_MAX);
  const p = fetchBytes(url).then((buf) => new Promise((resolve, reject) => {
    // decodeAudioData detaches its input: decode a copy so the cached bytes stay usable. The callback form works
    // on older Safari too.
    const r = ctx.decodeAudioData(buf.slice(0), resolve, reject);
    r?.catch?.(reject);
  }));
  return remember(decoded, url, p, DECODED_MAX);
}

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('voice timeout')), ms))]);

/** The running context, or null (before the first tap the device voice speaks instead). */
const liveCtx = () => {
  const ctx = audioContext();
  return ctx && ctx.state === 'running' ? ctx : null;
};

/** Fetch lines ahead of time (texts, or { text, speaker, clip } objects). Silent on any failure. */
export function preloadVoice(list) {
  if (!recordedVoiceOn() || typeof fetch !== 'function') return;
  for (const x of list ?? []) {
    const urls = typeof x === 'string' ? clipsFor(x) : x && clipsFor(x.text, x);
    for (const u of urls ?? []) fetchBytes(u).catch(() => {});
  }
}

/** The lines an item will most likely say: its prompt, its words, the answer, the grapheme sounds of its answer. */
export function preloadItem(item, prompt) {
  if (!item) return;
  const list = [prompt, item.say, item.answer, item.explain, ...(item.meanings ?? [])];
  for (const q of item.questions ?? []) list.push(q.say);
  for (const w of item.words ?? []) list.push(typeof w === 'string' ? w : w?.word);
  for (const g of item.graphemes ?? []) list.push({ clip: `g:${g}` });
  preloadVoice(list.filter(Boolean));
}

// ---- playback --------------------------------------------------------------------------------------------------------

let gen = 0;
let current = null;

/** Cut the clip playing now (and any queued piece of a composed line). */
export function stopClip() {
  gen++;
  const c = current;
  current = null;
  if (c) {
    try { c.stop(); } catch { /* already ended */ }
  }
}

/**
 * Play urls one after another. 'done' at the end of the last one, 'stopped' when stopClip() (or a newer line) cut
 * it, 'failed' when there is no running context or a file would not load (the caller falls back to the device voice).
 */
export async function playClips(urls) {
  const id = ++gen;
  const ctx = liveCtx();
  if (!ctx || !urls?.length) return 'failed';
  let bufs;
  try {
    bufs = await withTimeout(Promise.all(urls.map((u) => load(u, ctx))), LOAD_TIMEOUT_MS);
  } catch {
    return id === gen ? 'failed' : 'stopped';
  }
  for (let i = 0; i < bufs.length; i++) {
    if (id !== gen) return 'stopped';
    const ok = await new Promise((resolve) => {
      const src = ctx.createBufferSource();
      src.buffer = bufs[i];
      src.connect(ctx.destination);
      let settled = false;
      const end = (v) => {
        if (settled) return;
        settled = true;
        clearTimeout(safety);
        resolve(v);
      };
      // a context suspended mid-clip (tab hidden) never fires onended: the clip's length plus a margin ends it
      const safety = setTimeout(() => end(true), (bufs[i].duration + 1.5) * 1000);
      src.onended = () => end(true);
      current = { stop: () => { try { src.stop(); } catch { /* not started */ } end(false); } };
      try {
        src.start(i > 0 ? ctx.currentTime + GAP_S : 0);
      } catch {
        end(false);
      }
    });
    if (current && id === gen && i === bufs.length - 1) current = null;
    if (!ok) return 'stopped';
  }
  return id === gen ? 'done' : 'stopped';
}
