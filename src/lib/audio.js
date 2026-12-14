// Audio: the voice (say / sayAndWait / hush) and the old beep / wobble names, now small wrappers over the
// synthesized kit in sfx.js. The AudioContext and its first-tap unlock live in audioCtx.js; the parent's Sounds
// switch silences effects only, never the voice.
//
// The voice is the recorded voice cast (lib/voice.js: narrator, unicorn, Muddler, letter sounds) for every line
// that has a clip, and the device's speechSynthesis for the rest (and for everything when the parent picks
// "Voice: device", or before the first tap has started the AudioContext). Options for say / sayAndWait:
//   speaker  'unicorn' | 'muddler' | ... : whose recording to prefer when one text has several
//   clip     an index key to play instead of the text ('g:sh', a grapheme sound for sound-it-out)
//   rate     device voice only (a recording keeps its own pace)
import { play } from './sfx.js';
import { duckVoice, releaseVoice } from './music.js'; // the background music ducks while the voice speaks
import { audioContext } from './audioCtx.js';
import { clipsFor, playClips, stopClip, noteSaid, recordedVoiceOn } from './voice.js';
export { unlockAudio } from './audioCtx.js';
export { preloadVoice, preloadItem } from './voice.js';

export const beep = () => play('sparkle');
// the oops sound: one gentle rising bloop, identical every time (STYLE.md 7.4)
export const wobble = () => play('oops');

let speechId = 0;

/** The clips for this line if the recorded voice can play now, else null (then the device voice speaks). */
function recorded(text, opts) {
  if (!recordedVoiceOn()) return null;
  const ctx = audioContext();
  if (!ctx || ctx.state !== 'running') return null;
  return clipsFor(text, opts);
}

/** The device voice. Calls done() when it ends, errors, or is missing. */
function deviceSpeak(text, rate, done) {
  try {
    const synth = window.speechSynthesis;
    if (!synth || !text) return done?.();
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = rate;
    const endDuck = duckVoice(text);
    u.onend = u.onerror = () => { endDuck(); done?.(); };
    synth.speak(u);
  } catch {
    done?.();
  }
}

/** Stop whatever speaks now (either voice) without releasing the duck: the next line ducks again at once. */
function cut() {
  stopClip();
  try {
    window.speechSynthesis?.cancel();
  } catch {
    /* no device voice */
  }
}

/**
 * Speak `text`; `done` runs once when it has finished, was cut off, or could not play. A clip that fails to load
 * falls back to the device voice for that line.
 */
function speak(text, { rate = 0.9, speaker, clip } = {}, done) {
  const id = ++speechId;
  const urls = text || clip ? recorded(text, { speaker, clip }) : null;
  if (!urls) {
    noteSaid(text, false);
    cut();
    deviceSpeak(text, rate, done);
    return;
  }
  noteSaid(text, true);
  cut();
  const endDuck = duckVoice(text || clip);
  playClips(urls).then((r) => {
    endDuck();
    if (r === 'failed' && id === speechId) deviceSpeak(text, rate, done);
    else done?.(); // played, cut off, or superseded: never leave a waiter hanging
  });
}

/** Narration: fire and forget. */
export function say(text, opts) {
  speak(text, opts);
}

/**
 * Like say(), but resolves when the voice has finished (or was interrupted / is missing). Used for sequences such
 * as sound-it-out (sh - i - p). A safety delay resolves the device voice too, for devices that never fire `end`.
 */
export function sayAndWait(text, opts = {}) {
  return new Promise((resolve) => {
    let finished = false;
    let safety = null;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(safety);
      resolve();
    };
    if (!text && !opts.clip) return finish();
    // A safety for every line: a recording ends well inside it (~70 ms per character), and a recording that fails
    // to load falls back to the device voice, which may never fire `end`.
    safety = setTimeout(finish, 3000 + 110 * String(text || "").length);
    speak(text, opts, finish);
  });
}

/** Stops any narration in progress (a new screen, or the child tapped something else). */
export function hush() {
  speechId++;
  try {
    cut();
    releaseVoice();
  } catch {
    /* no voice */
  }
}
