import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { CELEBRATIONS, CELEBRATION_SOUND, pickCelebration, resetCelebrations } from '../games/celebrations.js';

const store = new Map();
vi.mock('./store.js', () => ({ get: (k, d) => (store.has(k) ? store.get(k) : d), set: (k, v) => store.set(k, v), store: {} }));

// a fake AudioContext that counts the sounds started
let started = 0;
let created = 0;
class FakeCtx {
  constructor() { created++; this.state = 'suspended'; this.currentTime = 0; this.sampleRate = 8000; this.destination = {}; }
  async resume() { this.state = 'running'; }
  createGain() { return { gain: { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect(n) { return n; } }; }
  createOscillator() { const self = this; return { frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect(n) { return n; }, start() { started++; }, stop() {} }; }
  createBufferSource() { return { connect(n) { return n; }, start() { started++; }, stop() {} }; }
  createBiquadFilter() { return { frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, Q: {}, connect(n) { return n; } }; }
  createBuffer(c, n) { return { sampleRate: this.sampleRate, getChannelData: () => new Float32Array(n) }; }
}

const { SOUNDS, SOUND_NAMES, MAX_SFX_S, soundDuration, play } = await import('./sfx.js');
const { unlockAudio } = await import('./audioCtx.js');
const { saveSettings, getSettings } = await import('./settings.js');
const audio = await import('./audio.js');

beforeEach(() => { started = 0; store.clear(); });

describe('sfx kit', () => {
  it('has the whole kit and every sound is short (<= 0.8 s)', () => {
    for (const n of ['tap', 'oops', 'sparkle', 'gift', ...CELEBRATIONS]) expect(SOUND_NAMES).toContain(n);
    for (const n of SOUND_NAMES) expect(soundDuration(n)).toBeLessThanOrEqual(MAX_SFX_S);
  });
  it('the oops bloop only rises: no falling "fail" tune', () => {
    for (const v of SOUNDS.oops) expect(v.f1).toBeGreaterThanOrEqual(v.f0);
    expect(soundDuration('oops')).toBeLessThan(0.5);
  });
  it('each celebration maps to its own existing sound', () => {
    for (const c of CELEBRATIONS) expect(SOUNDS[CELEBRATION_SOUND[c]]).toBeTruthy();
    expect(new Set(CELEBRATIONS.map((c) => CELEBRATION_SOUND[c])).size).toBe(CELEBRATIONS.length);
  });
});

describe('oops gag', () => {
  const frame = readFileSync(new URL('../games/GameFrame.jsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../styles/games.css', import.meta.url), 'utf8');
  it('lasts <= 1500 ms: the constant and every oops animation in the CSS', () => {
    expect(/OOPS_MS = (\d+)/.exec(frame)[1] * 1).toBeLessThanOrEqual(1500);
    const rules = css.split('\n').filter((l) => /is-oops|\.oops-/.test(l) && /animation:/.test(l));
    expect(rules.length).toBeGreaterThanOrEqual(3);
    for (const l of rules) for (const m of l.matchAll(/(\d+)ms/g)) expect(+m[1]).toBeLessThanOrEqual(1500);
  });
  it('has no random element in the wrong() path or the gag components', () => {
    const wrong = frame.slice(frame.indexOf('async function wrong('), frame.indexOf('async function right('));
    expect(wrong).not.toMatch(/Math\.random/);
    expect(frame.slice(frame.indexOf('function Goggles'), frame.indexOf('export function SpeakerIcon'))).not.toMatch(/Math\.random/);
  });
});

describe('pickCelebration', () => {
  it('never repeats the same kind twice in a row over 1000 seeded picks, and uses all six', () => {
    let s = 7;
    const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    resetCelebrations();
    let prev = null;
    const seen = new Set();
    for (let i = 0; i < 1000; i++) {
      const k = pickCelebration(rnd);
      expect(k).not.toBe(prev);
      prev = k;
      seen.add(k);
    }
    expect(seen.size).toBe(6);
  });
});

describe('playing and muting', () => {
  it('is silent and creates no AudioContext before the first tap', () => {
    globalThis.window = { AudioContext: FakeCtx };
    expect(play('sparkle')).toBe(false);
    expect(created).toBe(0);
    expect(started).toBe(0);
  });
  it('plays after unlock; Sounds off stops every sfx; back on plays again', async () => {
    globalThis.window = { AudioContext: FakeCtx };
    await unlockAudio();
    expect(created).toBe(1);
    expect(getSettings().soundOn).toBe(true); // default on
    for (const n of SOUND_NAMES) expect(play(n)).toBe(true);
    expect(started).toBeGreaterThan(0);
    saveSettings({ soundOn: false });
    started = 0;
    for (const n of SOUND_NAMES) expect(play(n)).toBe(false);
    expect(audio.beep()).toBe(false);
    expect(audio.wobble()).toBe(false);
    expect(started).toBe(0);
    saveSettings({ soundOn: true });
    expect(play('gift')).toBe(true);
  });
  it('the voice still plays when sounds are muted', () => {
    const spoken = [];
    globalThis.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
    globalThis.window = { speechSynthesis: { cancel() {}, speak: (u) => spoken.push(u.text) } };
    saveSettings({ soundOn: false, voice: 'device' }); // the device voice here; recorded clips: lib/voice.test.js
    audio.say('hello');
    expect(spoken).toEqual(['hello']);
  });
  it('unknown names are ignored', () => {
    expect(play('nope')).toBe(false);
  });
});
