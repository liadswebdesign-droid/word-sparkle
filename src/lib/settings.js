// Device-wide settings, ws:settings = {dailyLimitMin, soundOn}. The parent screen writes them; the timer reads them.
import { get, set } from './store.js';

export const LIMIT_OPTIONS = [15, 20, 30, 45, 60];
export const DEFAULT_LIMIT_MIN = 30;
export const MUSIC_VOLUMES = ['softer', 'quiet', 'louder'];
export const DEFAULT_MUSIC_VOLUME = 'quiet';

export function getSettings() {
  const s = get('settings', {});
  const limit = Number(s?.dailyLimitMin);
  return {
    dailyLimitMin: LIMIT_OPTIONS.includes(limit) ? limit : DEFAULT_LIMIT_MIN,
    soundOn: s?.soundOn !== false,
    // background music (lib/music.js): on by default, very quiet; volume is one of MUSIC_VOLUMES
    musicOn: s?.musicOn !== false,
    musicVolume: MUSIC_VOLUMES.includes(s?.musicVolume) ? s.musicVolume : DEFAULT_MUSIC_VOLUME,
    // the voice (lib/voice.js): 'recorded' plays the recorded clips, 'device' uses the tablet's own voice for all
    voice: s?.voice === 'device' ? 'device' : 'recorded',
  };
}
export function saveSettings(patch) {
  const next = { ...getSettings(), ...patch };
  set('settings', next);
  return next;
}
export const dailyLimitMin = () => getSettings().dailyLimitMin;
