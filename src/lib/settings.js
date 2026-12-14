// Device-wide settings, ws:settings = {dailyLimitMin, soundOn}. The parent screen writes them; the timer reads them.
import { get, set } from './store.js';

export const LIMIT_OPTIONS = [15, 20, 30, 45, 60];
export const DEFAULT_LIMIT_MIN = 30;

export function getSettings() {
  const s = get('settings', {});
  const limit = Number(s?.dailyLimitMin);
  return { dailyLimitMin: LIMIT_OPTIONS.includes(limit) ? limit : DEFAULT_LIMIT_MIN, soundOn: s?.soundOn !== false };
}
export function saveSettings(patch) {
  const next = { ...getSettings(), ...patch };
  set('settings', next);
  return next;
}
export const dailyLimitMin = () => getSettings().dailyLimitMin;
