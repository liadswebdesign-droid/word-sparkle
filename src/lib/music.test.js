import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const store = new Map();
vi.mock('./store.js', () => ({ get: (k, d) => (store.has(k) ? store.get(k) : d), set: (k, v) => store.set(k, v), store: {} }));

// A fake Web Audio: gains remember the last ramp target; sources count starts and stops.
let ctx;
class Param {
  constructor() { this.value = 0; this.target = null; }
  cancelScheduledValues() {}
  exponentialRampToValueAtTime() {}
  setValueAtTime(v) { this.value = v; }
  linearRampToValueAtTime(v) { this.target = v; this.value = v; } // jump to the end: we assert end values
}
class FakeCtx {
  constructor() {
    this.state = 'suspended'; this.currentTime = 0; this.destination = { id: 'dest' };
    this.gains = []; this.sources = []; this.suspends = 0; ctx = this;
  }
  async resume() { this.state = 'running'; }
  async suspend() { this.state = 'suspended'; this.suspends++; }
  createGain() { const g = { gain: new Param(), connect(n) { g.to = n; return n; }, disconnect() {} }; this.gains.push(g); return g; }
  createBufferSource() { const s = { loop: false, started: 0, stopped: 0, connect(n) { return n; }, start() { s.started++; }, stop() { s.stopped++; } }; this.sources.push(s); return s; }
  async decodeAudioData(b) { return { decoded: b.byteLength }; }
}

let fetched;
const settle = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); await new Promise((r) => setTimeout(r, 0)); };

let listeners;
let music, audio, settings, sfx;
beforeEach(async () => {
  vi.resetModules();
  store.clear();
  fetched = [];
  listeners = {};
  globalThis.fetch = vi.fn(async (url) => { fetched.push(url); return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }; });
  globalThis.document = {
    visibilityState: 'visible',
    createElement: () => ({ canPlayType: () => 'probably' }),
    addEventListener: (e, f) => { (listeners[e] ||= new Set()).add(f); },
    removeEventListener: (e, f) => listeners[e]?.delete(f),
  };
  const synth = { spoken: [], cancel() {}, speak(u) { synth.spoken.push(u); } };
  globalThis.window = { AudioContext: FakeCtx, speechSynthesis: synth };
  globalThis.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  ctx = null;
  music = await import('./music.js');
  audio = await import('./audio.js');
  settings = await import('./settings.js');
  sfx = await import('./sfx.js');
  settings.saveSettings({ voice: 'device' }); // these drive the device voice; the recorded one: lib/voice.test.js
  music._resetMusic();
});
afterEach(() => { music._resetMusic(); delete globalThis.window; delete globalThis.document; vi.useRealTimers(); });

const tap = async () => { for (const f of [...(listeners.pointerup || [])]) await f(); await settle(); };
const bus = () => ctx.gains[0].gain;

describe('screen -> track mapping', () => {
  it('maps the play screens, and leaves rest / parent silent', () => {
    for (const id of ['hub', 'map', 'garden', 'closet', 'phone', 'title', 'profiles']) expect(music.trackForScreen(id)).toBe('calm');
    for (const id of ['quest', 'play', 'placement', 'together']) expect(music.trackForScreen(id)).toBe('quest');
    for (const id of ['rest', 'parent', 'parent-gate', 'add-player', 'nope']) expect(music.trackForScreen(id)).toBeNull();
  });
  it('every screen in src/screens/ is deliberately mapped or deliberately silent', () => {
    const silent = ['rest', 'parent', 'parent-gate', 'add-player'];
    const ids = ['closet', 'hub', 'add-player', 'garden', 'map', 'phone', 'parent-gate', 'placement', 'parent', 'quest', 'rest', 'play', 'profiles', 'title', 'together'];
    for (const id of ids) expect(silent.includes(id) ? music.trackForScreen(id) === null : !!music.trackForScreen(id)).toBe(true);
  });
  it('the track files exist and are small, and are not in the precache globs', () => {
    for (const f of ['calm', 'quest']) for (const ext of ['ogg', 'mp3']) {
      const size = readFileSync(new URL(`../../public/music/${f}.${ext}`, import.meta.url)).length;
      expect(size).toBeGreaterThan(50_000);
      // Real recorded loops (70-75 s, ogg q3 / mp3 96k) are ~0.9 MB each; a device fetches one format, once, then
      // the runtime cache keeps it. Re-encode lower if a track goes past 1 MB.
      expect(size).toBeLessThan(1_000_000);
    }
    const cfg = readFileSync(new URL('../../vite.config.js', import.meta.url), 'utf8');
    expect(/globPatterns: \[[^\]]*(ogg|mp3)/.test(cfg)).toBe(false);
    expect(cfg).toMatch(/runtimeCaching/);
  });
});

describe('no autoplay before the first tap', () => {
  it('creates no AudioContext, fetches nothing, plays nothing until a tap', async () => {
    music.initMusic();
    music.musicScreen('hub');
    await settle();
    expect(ctx).toBeNull();
    expect(fetched).toEqual([]);
    expect(music.musicState().started).toBe(false);
  });
  it('the first tap unlocks the context, then the track is fetched once and plays looped', async () => {
    music.initMusic();
    music.musicScreen('hub');
    await tap();
    expect(ctx).not.toBeNull();
    expect(fetched).toEqual(['/music/calm.ogg']);
    expect(ctx.sources).toHaveLength(1);
    expect(ctx.sources[0].loop).toBe(true);
    expect(ctx.sources[0].started).toBe(1);
    expect(music.musicState().playing).toEqual(['calm']);
    expect(listeners.pointerup.size).toBe(0); // the one-shot listeners are gone
  });
  it('uses mp3 where the browser cannot play Vorbis', async () => {
    document.createElement = () => ({ canPlayType: () => '' });
    music.initMusic();
    music.musicScreen('hub');
    await tap();
    expect(fetched).toEqual(['/music/calm.mp3']);
  });
  it('a screen set after the tap starts at once', async () => {
    music.initMusic();
    await tap();
    music.musicScreen('quest');
    await settle();
    expect(music.musicState().playing).toEqual(['quest']);
  });
});

describe('crossfade', () => {
  it('hub -> map keeps one track; -> quest fades calm out and quest in; each file is fetched once', async () => {
    music.initMusic();
    music.musicScreen('hub');
    await tap();
    music.musicScreen('map');
    await settle();
    expect(ctx.sources).toHaveLength(1);
    music.musicScreen('quest');
    await settle();
    expect(ctx.sources).toHaveLength(2);
    const [calmG, questG] = [ctx.gains[1].gain, ctx.gains[2].gain]; // gains[0] is the bus
    expect(calmG.target).toBe(0);
    expect(questG.target).toBe(1);
    music.musicScreen('hub');
    await settle();
    expect(calmG.target).toBe(1);
    expect(questG.target).toBe(0);
    expect(fetched).toEqual(['/music/calm.ogg', '/music/quest.ogg']);
    expect(ctx.sources).toHaveLength(2); // the first track is re-used while it is still alive
  });
  it('rest / parent go silent: the track fades out and is stopped after the fade', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    music.initMusic();
    music.musicScreen('hub');
    await vi.advanceTimersByTimeAsync(0);
    for (const f of [...listeners.pointerup]) await f();
    await vi.advanceTimersByTimeAsync(10);
    expect(ctx.sources[0].started).toBe(1);
    music.musicScreen('rest');
    expect(ctx.gains[1].gain.target).toBe(0);
    await vi.advanceTimersByTimeAsync(2000);
    expect(ctx.sources[0].stopped).toBe(1);
    expect(music.musicState().playing).toEqual([]);
  });
});

describe('crossfade timing', () => {
  it('the old track keeps fading until the fade is over, whatever applied earlier', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    music.initMusic();
    music.musicScreen('hub');
    for (const f of [...listeners.pointerup]) await f();
    await vi.advanceTimersByTimeAsync(10);
    music.duckSfx(0.5); // an earlier apply() must not leave a timer that cuts the next fade short
    await vi.advanceTimersByTimeAsync(1200);
    music.musicScreen('quest');
    await vi.advanceTimersByTimeAsync(600);
    expect(music.musicState().playing.sort()).toEqual(['calm', 'quest']);
    await vi.advanceTimersByTimeAsync(1500);
    expect(music.musicState().playing).toEqual(['quest']);
    expect(ctx.sources[0].stopped).toBe(1);
  });
});

describe('level, mute and settings', () => {
  it('defaults to on, quiet', () => {
    expect(settings.getSettings()).toMatchObject({ musicOn: true, musicVolume: 'quiet' });
    expect(settings.getSettings().soundOn).toBe(true); // untouched
  });
  it('quiet bus gain is about -20 dB, softer lower, louder higher', async () => {
    music.initMusic();
    music.musicScreen('hub');
    await tap();
    expect(bus().target).toBeCloseTo(0.1, 5);
    settings.saveSettings({ musicVolume: 'softer' });
    music.refreshMusic();
    expect(bus().target).toBeCloseTo(0.05, 5);
    settings.saveSettings({ musicVolume: 'louder' });
    music.refreshMusic();
    expect(bus().target).toBeCloseTo(0.2, 5);
  });
  it('Off silences the bus and fades the track; On brings it back', async () => {
    music.initMusic();
    music.musicScreen('hub');
    await tap();
    settings.saveSettings({ musicOn: false });
    music.refreshMusic();
    expect(bus().target).toBe(0);
    expect(ctx.gains[1].gain.target).toBe(0);
    settings.saveSettings({ musicOn: true });
    music.refreshMusic();
    await settle();
    expect(bus().target).toBeCloseTo(0.1, 5);
    expect(ctx.gains[1].gain.target).toBe(1);
  });
  it('music off from the start: nothing is even fetched', async () => {
    settings.saveSettings({ musicOn: false });
    music.initMusic();
    music.musicScreen('hub');
    await tap();
    expect(fetched).toEqual([]);
  });
  it('a bad stored volume falls back to quiet', () => {
    store.set('settings', { musicVolume: 'LOUD', musicOn: 'x' });
    expect(settings.getSettings()).toMatchObject({ musicOn: true, musicVolume: 'quiet' });
  });
});

describe('ducking', () => {
  it('say() lowers the bus while the voice speaks and releases when it ends', async () => {
    music.initMusic();
    music.musicScreen('hub');
    await tap();
    expect(bus().target).toBeCloseTo(0.1, 5);
    audio.say('the cat sat');
    const u = window.speechSynthesis.spoken[0];
    expect(bus().target).toBeCloseTo(0.1 * music.VOICE_DUCK, 5);
    expect(music.musicState().voiceDucked).toBe(true);
    u.onend();
    expect(bus().target).toBeCloseTo(0.1, 5);
  });
  it('an older utterance ending late does not un-duck a newer one', async () => {
    music.initMusic();
    await tap();
    music.musicScreen('hub');
    audio.say('one');
    audio.say('two'); // cancel() makes the browser fire the first one's end
    window.speechSynthesis.spoken[0].onend();
    expect(music.musicState().voiceDucked).toBe(true);
    window.speechSynthesis.spoken[1].onend();
    expect(music.musicState().voiceDucked).toBe(false);
  });
  it('hush() releases; the safety timer releases when the voice never fires end', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    music.initMusic();
    for (const f of [...listeners.pointerup]) await f();
    await vi.advanceTimersByTimeAsync(10);
    audio.say('x');
    expect(music.musicState().voiceDucked).toBe(true);
    audio.hush();
    expect(music.musicState().voiceDucked).toBe(false);
    audio.say('hello there');
    await vi.advanceTimersByTimeAsync(5000);
    expect(music.musicState().voiceDucked).toBe(false);
  });
  it('sayAndWait ducks too and releases when it resolves', async () => {
    music.initMusic();
    await tap();
    const p = audio.sayAndWait('sh');
    expect(music.musicState().voiceDucked).toBe(true);
    window.speechSynthesis.spoken[0].onend();
    await p;
    expect(music.musicState().voiceDucked).toBe(false);
  });
  it('a sound effect dips the music, the tap does not', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    music.initMusic();
    music.musicScreen('hub');
    for (const f of [...listeners.pointerup]) await f();
    await vi.advanceTimersByTimeAsync(10);
    // the effects need their own oscillator nodes on the fake
    ctx.createOscillator = () => ({ frequency: new Param(), connect(n) { return n; }, start() {}, stop() {} });
    ctx.createBiquadFilter = () => ({ frequency: new Param(), Q: {}, connect(n) { return n; } });
    ctx.createBuffer = (c, n) => ({ sampleRate: 44100, getChannelData: () => new Float32Array(n) });
    ctx.sampleRate = 44100;
    ctx.state = 'running';
    expect(sfx.play('tap')).toBe(true);
    expect(music.musicState().sfxDucked).toBe(false);
    expect(sfx.play('sparkle')).toBe(true);
    expect(music.musicState().sfxDucked).toBe(true);
    expect(bus().target).toBeCloseTo(0.1 * music.SFX_DUCK, 5);
    await vi.advanceTimersByTimeAsync(1500);
    expect(music.musicState().sfxDucked).toBe(false);
    expect(bus().target).toBeCloseTo(0.1, 5);
  });
  it('voice and effect ducks stack', async () => {
    music.initMusic();
    await tap();
    music.musicScreen('hub');
    audio.say('x');
    music.duckSfx(0.5);
    expect(bus().target).toBeCloseTo(0.1 * music.VOICE_DUCK * music.SFX_DUCK, 5);
  });
});

describe('hidden tab', () => {
  it('suspends the context when hidden and resumes when shown', async () => {
    music.initMusic();
    music.musicScreen('hub');
    await tap();
    expect(ctx.state).toBe('running');
    document.visibilityState = 'hidden';
    for (const f of listeners.visibilitychange) f();
    expect(ctx.suspends).toBe(1);
    expect(ctx.state).toBe('suspended');
    document.visibilityState = 'visible';
    for (const f of listeners.visibilitychange) f();
    await settle();
    expect(ctx.state).toBe('running');
  });
  it('does nothing when hidden before the first tap', () => {
    music.initMusic();
    document.visibilityState = 'hidden';
    for (const f of listeners.visibilitychange) f();
    expect(ctx).toBeNull();
  });
});
