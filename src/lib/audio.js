// Audio unlock: an AudioContext may only start from a user gesture, so the first tap resumes it.
let ctx;
export async function unlockAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx ||= new AC();
  if (ctx.state !== 'running') await ctx.resume();
  return ctx;
}

export function beep() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(660, t);
  osc.frequency.exponentialRampToValueAtTime(990, t + 0.15);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.32);
}

// The oops sound (STYLE.md 7.4): one soft falling wobble, identical every time. Never a buzzer.
export function wobble() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(520, t);
  osc.frequency.linearRampToValueAtTime(440, t + 0.12);
  osc.frequency.linearRampToValueAtTime(500, t + 0.24);
  osc.frequency.linearRampToValueAtTime(390, t + 0.4);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.16, t + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.47);
}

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
