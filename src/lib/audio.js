// Audio: the narrator voice (say / sayAndWait / hush) and the old beep / wobble names, now small wrappers over the
// synthesized kit in sfx.js. The AudioContext and its first-tap unlock live in audioCtx.js; the parent's Sounds
// switch silences effects only, never the voice.
import { play } from './sfx.js';
export { unlockAudio } from './audioCtx.js';

export const beep = () => play('sparkle');
// the oops sound: one gentle rising bloop, identical every time (STYLE.md 7.4)
export const wobble = () => play('oops');

/**
 * Like say(), but resolves when the voice has finished (or was interrupted / is missing). Used for sequences such
 * as sound-it-out (sh - i - p). A safety delay resolves it too, for devices whose voice never fires `end`.
 */
export function sayAndWait(text, { rate = 0.9 } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(safety);
      resolve();
    };
    const safety = setTimeout(finish, 900 + 110 * String(text || '').length);
    try {
      const synth = window.speechSynthesis;
      if (!synth || !text) return finish();
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      u.rate = rate;
      u.onend = finish;
      u.onerror = finish;
      synth.speak(u);
    } catch {
      finish();
    }
  });
}

/** Stops any narration in progress (a new screen, or the child tapped something else). */
export function hush() {
  try {
    window.speechSynthesis?.cancel();
  } catch {
    /* no voice */
  }
}

// Narration. Shortcut: the device voice (American English) until the clip pipeline (PLAN T3.4) exists; then this
// plays the pre-made clip for the same text and keeps the device voice for missing clips.
export function say(text) {
  try {
    const synth = window.speechSynthesis;
    if (!synth || !text) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = 0.9;
    synth.speak(u);
  } catch {
    /* no voice on this device */
  }
}
