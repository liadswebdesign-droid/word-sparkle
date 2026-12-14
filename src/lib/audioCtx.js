// The one shared AudioContext. Browsers only let it start from a user gesture, so nothing here creates it until the
// first tap calls unlockAudio() (PLAN 4.9). soundOn() is the parent's "Sounds on/off" switch (settings.soundOn):
// it silences the effects only, never the voice (say / sayAndWait in audio.js do not look at it).
import { getSettings } from './settings.js';

let ctx = null;

export async function unlockAudio() {
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!AC) return null;
  ctx ||= new AC();
  if (ctx.state !== 'running') {
    try {
      await ctx.resume();
    } catch {
      /* still locked: the next tap tries again */
    }
  }
  return ctx;
}

/** The context if a tap has already created it, else null (effects stay silent until then). */
export const audioContext = () => ctx;
export const soundOn = () => getSettings().soundOn;
