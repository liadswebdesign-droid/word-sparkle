// Background music: one quiet looping track per kind of screen, crossfaded when the screen changes.
//
//   App.jsx       musicScreen(screenId)         on every screen change (tells the player what is showing)
//   main.jsx      initMusic()                   installs the first-tap unlock and the hidden-tab pause
//   audio.js      duckVoice(text) / releaseVoice()   the narrator speaking lowers the music
//   sfx.js        duckSfx(seconds)              a sound effect lowers it a little
//   Parent.jsx    refreshMusic()                after the grown-up changed Music on/off or its volume
//
// Rules (all tested in music.test.js):
//   - Nothing is created, fetched or played before the first tap: the AudioContext comes from audioCtx.js
//     (unlockAudio), the same one the effects use.
//   - Tracks are looping files in public/music/ (ogg where the browser plays Vorbis, else mp3), fetched and decoded
//     ONCE on first use, played through an AudioBufferSourceNode with loop = true (sample-exact loop). They are not
//     in the service worker precache; vite.config.js has a runtime CacheFirst rule so they cache on first play.
//   - TRACK_FOR maps a screen to a track. Rest, the PIN pad, the Parent area and Add player get none: silence.
//   - Level: LEVELS (settings.musicVolume) is the gain on the bus; the tracks themselves are mastered at about
//     -17 dBFS RMS. While the narrator speaks the bus drops by VOICE_DUCK, while an effect plays by SFX_DUCK.
//   - The page hidden: the context is suspended (no sound, no work); coming back resumes it.
import { unlockAudio } from './audioCtx.js';
import { getSettings } from './settings.js';

export const TRACKS = ['calm', 'quest'];
/** screen id -> track. Anything not listed is silent (rest, parent-gate, parent, add-player). */
export const TRACK_FOR = {
  title: 'calm',
  profiles: 'calm',
  hub: 'calm',
  map: 'calm',
  garden: 'calm',
  closet: 'calm',
  phone: 'calm',
  placement: 'quest',
  challenge: 'quest',
  quest: 'quest',
  adventure: 'quest',
  play: 'quest',
  together: 'quest',
};
export const trackForScreen = (id) => TRACK_FOR[id] || null;

/** bus gain per volume step (settings.musicVolume). "quiet" is the default, about -20 dB. */
export const LEVELS = { softer: 0.05, quiet: 0.1, louder: 0.2 };
export const VOICE_DUCK = 0.3; // x gain while the narrator speaks (about -10 dB more)
export const SFX_DUCK = 0.6; // x gain while a sound effect plays (about -4 dB more)
export const MIN_SFX_DUCK_S = 0.2; // the soft tap is too short to be worth a dip
export const FADE_S = 1.5; // crossfade between tracks, fade in / out
export const DUCK_DOWN_S = 0.25;
export const DUCK_UP_S = 1.0;

const state = {
  ctx: null,
  bus: null,
  started: false, // the first tap has happened and the context exists
  screen: null,
  voices: {}, // track -> { src, gain }
  buffers: {}, // track -> Promise<AudioBuffer>
  voiceId: 0,
  voiceDucked: false,
  voiceTimer: null,
  sfxDucked: false,
  sfxTimer: null,
  suspended: false, // we suspended the context because the page is hidden
  stopTimer: null,
  listening: false,
};

const wanted = () => {
  const s = getSettings();
  return s.musicOn ? trackForScreen(state.screen) : null;
};

/** The bus gain the current settings and ducks ask for. */
export function busTarget() {
  const s = getSettings();
  if (!s.musicOn) return 0;
  return (LEVELS[s.musicVolume] ?? LEVELS.quiet) * (state.voiceDucked ? VOICE_DUCK : 1) * (state.sfxDucked ? SFX_DUCK : 1);
}

function ramp(param, value, seconds, now) {
  param.cancelScheduledValues?.(now);
  param.setValueAtTime(param.value, now);
  param.linearRampToValueAtTime(value, now + seconds);
}

function trackUrl(name) {
  let ogg = false;
  try {
    ogg = !!document.createElement('audio').canPlayType('audio/ogg; codecs="vorbis"');
  } catch {
    /* no audio element: mp3 */
  }
  return `${import.meta.env?.BASE_URL ?? '/'}music/${name}.${ogg ? 'ogg' : 'mp3'}`;
}

/** Fetch + decode a track once. A failure (offline on first play) is forgotten so the next change retries. */
function load(name) {
  if (!state.buffers[name]) {
    state.buffers[name] = fetch(trackUrl(name))
      .then((r) => {
        if (!r.ok) throw new Error(`music ${name}: ${r.status}`);
        return r.arrayBuffer();
      })
      .then((data) => state.ctx.decodeAudioData(data))
      .catch((e) => {
        delete state.buffers[name];
        throw e;
      });
  }
  return state.buffers[name];
}

async function startVoice(name) {
  if (state.voices[name]) return;
  let buffer;
  try {
    buffer = await load(name);
  } catch {
    return; // silent: music is a nicety
  }
  if (!state.started || wanted() !== name || state.voices[name]) return; // the screen changed while it loaded
  const { ctx } = state;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  gain.connect(state.bus);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  src.connect(gain);
  src.start(0);
  state.voices[name] = { src, gain, target: 1 };
  ramp(gain.gain, 1, FADE_S, ctx.currentTime);
}

function stopSilent() {
  // (re)start the clock at every change: a timer left over from an earlier apply() would cut a fade short
  clearTimeout(state.stopTimer);
  state.stopTimer = setTimeout(() => {
    state.stopTimer = null;
    const want = wanted();
    for (const [name, v] of Object.entries(state.voices)) {
      if (name === want) continue;
      try {
        v.src.stop();
        v.gain.disconnect();
      } catch {
        /* already stopped */
      }
      delete state.voices[name];
    }
  }, (FADE_S + 0.2) * 1000);
}

/** Bring the sound in line with: the screen, the settings, the ducks. Cheap; call it after any change. */
function apply(rampS = DUCK_DOWN_S) {
  if (!state.started || !state.ctx) return;
  const { ctx } = state;
  const want = wanted();
  ramp(state.bus.gain, busTarget(), rampS, ctx.currentTime);
  for (const [name, v] of Object.entries(state.voices)) {
    const to = name === want ? 1 : 0;
    if (v.target !== to) {
      v.target = to;
      ramp(v.gain.gain, to, FADE_S, ctx.currentTime);
    }
  }
  if (want) startVoice(want);
  stopSilent();
}

async function onFirstTap() {
  const ctx = await unlockAudio();
  if (!ctx) return; // no Web Audio here, or still locked: the next tap tries again
  removeTapListeners();
  state.ctx = ctx;
  state.bus = ctx.createGain();
  state.bus.gain.value = 0;
  state.bus.connect(ctx.destination);
  state.started = true;
  apply(0.05);
}

const TAP_EVENTS = ['pointerup', 'click', 'keydown']; // pointerup/click count as a gesture on iOS; pointerdown does not
function removeTapListeners() {
  if (typeof document === 'undefined') return;
  for (const e of TAP_EVENTS) document.removeEventListener(e, onFirstTap, true);
}

function onVisibility() {
  const ctx = state.ctx;
  if (!ctx) return;
  if (document.visibilityState === 'hidden') {
    if (ctx.state === 'running') {
      state.suspended = true;
      ctx.suspend?.();
    }
  } else if (state.suspended) {
    state.suspended = false;
    Promise.resolve(ctx.resume?.()).catch(() => {});
  }
}

/** Once, from main.jsx. Waits for the first tap; installs the hidden-tab pause. */
export function initMusic() {
  if (state.listening || typeof document === 'undefined') return;
  state.listening = true;
  for (const e of TAP_EVENTS) document.addEventListener(e, onFirstTap, true);
  document.addEventListener('visibilitychange', onVisibility);
}

/** App.jsx: the screen showing now. Switches the track (crossfade) or goes silent. */
export function musicScreen(id) {
  state.screen = id;
  apply();
}

/** The Parent panel changed Music on/off or the volume. */
export const refreshMusic = () => apply(0.4);

// ---- ducking ---------------------------------------------------------------------------------------------------

/**
 * The narrator is about to speak `text`: lower the music. Returns the function that ends THIS utterance's duck
 * (a newer utterance's duck is never ended by an older one: speechSynthesis.cancel() fires the old one's end late).
 * A safety timer ends it too for devices whose voice never fires `end`.
 */
export function duckVoice(text) {
  const id = ++state.voiceId;
  state.voiceDucked = true;
  clearTimeout(state.voiceTimer);
  state.voiceTimer = setTimeout(() => endVoice(id), 1500 + 130 * String(text || '').length);
  apply(DUCK_DOWN_S);
  return () => endVoice(id);
}
function endVoice(id) {
  if (id !== state.voiceId || !state.voiceDucked) return;
  clearTimeout(state.voiceTimer);
  state.voiceDucked = false;
  apply(DUCK_UP_S);
}
/** hush(): nobody is speaking any more. */
export const releaseVoice = () => endVoice(state.voiceId);

/** A sound effect of `seconds` plays: a gentle dip for its length. */
export function duckSfx(seconds) {
  if (!(seconds >= MIN_SFX_DUCK_S)) return;
  state.sfxDucked = true;
  clearTimeout(state.sfxTimer);
  state.sfxTimer = setTimeout(() => {
    state.sfxDucked = false;
    apply(DUCK_UP_S);
  }, seconds * 1000 + 100);
  apply(DUCK_DOWN_S);
}

// ---- test hooks ------------------------------------------------------------------------------------------------

/** What the player is doing now (tests and the QA scripts read this). */
export function musicState() {
  return {
    started: state.started,
    screen: state.screen,
    want: wanted(),
    playing: Object.keys(state.voices),
    trackGains: Object.fromEntries(Object.entries(state.voices).map(([n, v]) => [n, +v.gain.gain.value.toFixed(3)])),
    busGain: state.bus ? state.bus.gain.value : null,
    busTarget: busTarget(),
    voiceDucked: state.voiceDucked,
    sfxDucked: state.sfxDucked,
    suspended: state.suspended,
  };
}
export function _resetMusic() {
  clearTimeout(state.voiceTimer);
  clearTimeout(state.sfxTimer);
  clearTimeout(state.stopTimer);
  removeTapListeners();
  if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
  Object.assign(state, {
    ctx: null, bus: null, started: false, screen: null, voices: {}, buffers: {}, voiceId: 0, voiceDucked: false,
    voiceTimer: null, sfxDucked: false, sfxTimer: null, suspended: false, stopTimer: null, listening: false,
  });
}

// Dev only: the QA scripts read the player from the page (a dynamic import would get a second module instance).
if (import.meta.env?.DEV && typeof window !== 'undefined') window.__music = { musicState };
