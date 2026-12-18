// Sound effects, synthesized with the Web Audio API (no files, no downloads). Short, soft, mixed under the voice.
//
//   import { play } from '../lib/sfx.js';
//   play('sparkle');   // a sparkle earned           play('gift');    // a gift opens
//   play('tap');       // a soft tap                 play('oops');    // the gentle bloop of the oops gag
//   play('burst' | 'confetti' | 'wave' | 'hop' | 'dash' | 'pop');   // the six celebrations (games/celebrations.js maps them)
//   play('doorbell');  // her sister knocks (T5.2): a soft two-note ding-dong
//
// play() returns true if it started a sound. It is silent (false) when the parent turned Sounds off, before the first
// tap has unlocked audio (audioCtx.js), or for an unknown name. It never throws. The voice is not affected by the mute.
// Every sound is plain data in SOUNDS (a list of voices), so the shape is testable: each is <= 0.8 s, and the oops
// bloop only ever rises (never a descending "fail" tune, never a buzzer).
// Voice: { f0, f1 (glide to), at, dur, vol, type } = an oscillator; { noise: true, f0, f1 (band-pass sweep), ... } = air.
import { audioContext, soundOn } from './audioCtx.js';
import { duckSfx } from './music.js';

export const MASTER_GAIN = 0.55; // under the narrator
export const MAX_SFX_S = 0.8;

const o = (f0, f1, at, dur, vol = 0.14, type = 'sine') => ({ type, f0, f1, at, dur, vol });
const air = (f0, f1, at, dur, vol = 0.08) => ({ noise: true, f0, f1, at, dur, vol });
// C5 E5 G5 C6 E6 G6 C7 (Hz)
const C5 = 523.25, E5 = 659.25, G5 = 783.99, C6 = 1046.5, E6 = 1318.5, G6 = 1568, C7 = 2093;

export const SOUNDS = {
  // soft wooden tick
  tap: [o(720, 640, 0, 0.07, 0.12)],
  // the oops "bloop": a round bubble that rises, then a smaller one. Rising and cheerful, never a buzzer.
  oops: [o(280, 520, 0, 0.16, 0.2), o(380, 640, 0.17, 0.12, 0.14), o(900, 900, 0.17, 0.05, 0.03)],
  // burst: a rising C major arpeggio with a soft ring on top
  burst: [o(C5, C5, 0, 0.25, 0.13), o(E5, E5, 0.08, 0.25, 0.13), o(G5, G5, 0.16, 0.25, 0.13), o(C6, C6, 0.24, 0.5, 0.15, 'triangle'), o(G6, G6, 0.24, 0.45, 0.05)],
  // confetti: a handful of fast high pings, like tiny bells
  confetti: [o(E6, E6, 0, 0.15, 0.09), o(G6, G6, 0.06, 0.15, 0.09), o(C7, C7, 0.12, 0.18, 0.08), o(G6, G6, 0.2, 0.15, 0.08), o(E6, E6, 0.27, 0.15, 0.08), o(C7, C7, 0.34, 0.3, 0.08), o(E6, E6, 0.42, 0.25, 0.07)],
  // wave: one long up-glide that curls over at the top
  wave: [o(392, 1175, 0, 0.5, 0.12), o(1175, 1318, 0.5, 0.25, 0.1), o(784, 2350, 0, 0.5, 0.04)],
  // hop: two springy boings and a soft landing ding
  hop: [o(260, 620, 0, 0.17, 0.17, 'triangle'), o(300, 700, 0.2, 0.17, 0.17, 'triangle'), o(G5, G5, 0.42, 0.3, 0.12)],
  // dash: a whoosh of air sweeping across, then a finish chime
  dash: [air(350, 2600, 0, 0.5, 0.1), o(E5, E5, 0.46, 0.3, 0.11), o(C6, C6, 0.52, 0.28, 0.12)],
  // pop: a bubble pop (quick up-chirp + a tick of air) then a bright ding
  pop: [o(500, 1250, 0, 0.07, 0.16), air(2500, 2500, 0, 0.03, 0.09), o(G6, G6, 0.1, 0.25, 0.12), o(C7, C7, 0.1, 0.25, 0.05)],
  // sparkle earned: a glassy two-note chime with a high shimmer
  sparkle: [o(E6, E6, 0, 0.7, 0.11), o(C7, C7, 0.09, 0.7, 0.09), o(G6 * 2, G6 * 2, 0.18, 0.55, 0.035)],
  // gift opens: a ribbon rustle, then a warm "ta-da" triad
  // a soft ding-dong, the friendly doorbell: two round bell notes, the second lower and longer
  doorbell: [o(E5 * 2, E5 * 2, 0, 0.32, 0.12, 'triangle'), o(E5, E5, 0, 0.32, 0.05), o(C5 * 2, C5 * 2, 0.3, 0.48, 0.12, 'triangle'), o(C5, C5, 0.3, 0.48, 0.05)],
  gift: [air(1800, 5000, 0, 0.2, 0.06), o(C5, C5, 0.2, 0.55, 0.12, 'triangle'), o(E5, E5, 0.25, 0.5, 0.12, 'triangle'), o(G5, G5, 0.3, 0.45, 0.12, 'triangle'), o(C6, C6, 0.3, 0.45, 0.07)],
  // the adventure (adventure/view.js, acts.js): quick and quiet, they come often
  'adv-jump': [o(300, 560, 0, 0.13, 0.09, 'triangle')],
  'adv-land': [o(190, 120, 0, 0.07, 0.1), air(500, 300, 0, 0.06, 0.04)],
  'adv-boing': [o(220, 760, 0, 0.2, 0.15, 'triangle'), o(440, 900, 0.05, 0.2, 0.05)],
  'adv-puff': [air(600, 1500, 0, 0.22, 0.09), o(330, 480, 0, 0.16, 0.08)],
  'adv-splash': [air(900, 3200, 0, 0.32, 0.1), o(420, 900, 0.05, 0.14, 0.07), o(520, 1100, 0.17, 0.12, 0.05)],
  'adv-whoosh': [air(400, 2200, 0, 0.45, 0.08)],
  'adv-giggle': [o(880, 1100, 0, 0.08, 0.08), o(990, 1240, 0.11, 0.08, 0.08), o(880, 1180, 0.22, 0.08, 0.07), o(1046, 1400, 0.33, 0.1, 0.07)],
  'adv-chomp': [air(1400, 700, 0, 0.09, 0.12), o(240, 330, 0, 0.09, 0.1, 'triangle')],
  'adv-knock': [o(210, 170, 0, 0.07, 0.16, 'triangle'), air(900, 700, 0, 0.04, 0.06)],
  'adv-door': [air(250, 700, 0, 0.5, 0.07), o(196, 262, 0, 0.45, 0.07, 'triangle'), o(G5, G5, 0.45, 0.3, 0.1)],
  'adv-yawn': [o(330, 520, 0, 0.3, 0.07), o(520, 300, 0.3, 0.45, 0.07)],
  // stars one after the other climb this scale, a soft bell each
  ...Object.fromEntries([C5, 587.33, E5, G5, 880, C6, 1174.66, E6].map((f, i) => [`adv-star-${i}`, [o(f * 2, f * 2, 0, 0.3, 0.07), o(f, f, 0, 0.22, 0.06, 'triangle')]])),
};
export const SOUND_NAMES = Object.keys(SOUNDS);
/** How long a sound lasts, in seconds (its latest voice end). */
export const soundDuration = (name) => Math.max(...SOUNDS[name].map((v) => v.at + v.dur));

let noiseBuf = null;
function noise(ctx) {
  if (!noiseBuf || noiseBuf.sampleRate !== ctx.sampleRate) {
    noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.6), ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    let s = 12345; // fixed seed: the same air every time
    for (let i = 0; i < d.length; i++) {
      s = (s * 1664525 + 1013904223) >>> 0;
      d[i] = (s / 2 ** 31 - 1) * 0.6;
    }
  }
  return noiseBuf;
}

function voice(ctx, out, v, t0) {
  const t = t0 + v.at;
  const end = t + v.dur;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(v.vol, t + Math.min(0.015, v.dur / 3));
  gain.gain.exponentialRampToValueAtTime(0.0001, end);
  let src;
  if (v.noise) {
    src = ctx.createBufferSource();
    src.buffer = noise(ctx);
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(v.f0, t);
    bp.frequency.exponentialRampToValueAtTime(v.f1, end);
    src.connect(bp).connect(gain);
  } else {
    src = ctx.createOscillator();
    src.type = v.type;
    src.frequency.setValueAtTime(v.f0, t);
    if (v.f1 !== v.f0) src.frequency.exponentialRampToValueAtTime(v.f1, end);
    src.connect(gain);
  }
  gain.connect(out);
  src.start(t);
  src.stop(end + 0.02);
}

/** Plays a named effect. Returns true if a sound started. Never throws. */
export function play(name) {
  const spec = SOUNDS[name];
  if (!spec || !soundOn()) return false;
  const ctx = audioContext();
  if (!ctx || ctx.state !== 'running') return false;
  try {
    const out = ctx.createGain();
    out.gain.value = MASTER_GAIN;
    out.connect(ctx.destination);
    const t0 = ctx.currentTime + 0.01;
    for (const v of spec) voice(ctx, out, v, t0);
    duckSfx(soundDuration(name)); // the background music dips for the length of the sound
    return true;
  } catch {
    return false;
  }
}
