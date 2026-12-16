import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { voiceKey, wordKey } from './voice-key.js';
import { voiceHash } from '../../scripts/voice-hash.mjs';
import realIndex from './voice-index.json';
import stagesData from '../../content/stages.json';

const store = new Map();
vi.mock('./store.js', () => ({ get: (k, d) => (store.has(k) ? store.get(k) : d), set: (k, v) => store.set(k, v), store: {} }));
vi.mock('./voice-index.json', () => ({
  default: {
    v: 1,
    lines: {
      'read it.': { narrator: 'aaaaaaaaaaaaaaa1' },
      'now make mat!': { narrator: 'aaaaaaaaaaaaaaa2' },
      'tap it!': { narrator: 'aaaaaaaaaaaaaaa3', unicorn: 'bbbbbbbbbbbbbbb3' },
      'i am the muddler. i nap in a pan!': { muddler: 'ccccccccccccccc1' },
      'w:dog': { narrator: 'ddddddddddddddd1' },
      'g:sh': { letters: 'eeeeeeeeeeeeeee1' },
      'a bug is a little crawly insect': { narrator: 'fffffffffffffff1' },
      'it is funny because the bug is telling you not to bug it.': { narrator: 'fffffffffffffff2' },
      'tap, tap, tap!': { narrator: 'fffffffffffffff3' },
      '3 out of 7.': { narrator: 'fffffffffffffff4' },
    },
  },
}));

// A fake Web Audio: a buffer source "plays" for its buffer's duration (fake timers drive it).
let ctx;
class FakeCtx {
  constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = {}; this.sources = []; ctx = this; }
  async resume() { this.state = 'running'; }
  createGain() { return { gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} }, connect() {}, disconnect() {} }; }
  createBufferSource() {
    const s = {
      started: 0, stopped: 0, connect() {},
      start() { s.started++; s.t = setTimeout(() => s.onended?.(), s.buffer.duration * 1000); },
      stop() { s.stopped++; clearTimeout(s.t); setTimeout(() => s.onended?.(), 0); },
    };
    this.sources.push(s);
    return s;
  }
  decodeAudioData(buf, ok) { const b = { duration: 0.5 }; ok?.(b); return Promise.resolve(b); }
}

let audio, voice, fetched, spoken;
const flush = async () => { for (let i = 0; i < 24; i++) await Promise.resolve(); };

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  store.clear();
  fetched = [];
  spoken = [];
  globalThis.fetch = vi.fn(async (url) => { fetched.push(url); return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }; });
  const synth = { cancel() {}, speak(u) { spoken.push(u); } };
  globalThis.window = { AudioContext: FakeCtx, speechSynthesis: synth };
  globalThis.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  audio = await import('./audio.js');
  voice = await import('./voice.js');
  await audio.unlockAudio();
});
afterEach(() => { delete globalThis.window; vi.useRealTimers(); });

describe('keys and file names', () => {
  it('voiceKey ignores case, curly quotes and spaces, keeps punctuation', () => {
    expect(voiceKey('  Read it.   Then tap the PICTURE! ')).toBe('read it. then tap the picture!');
    expect(voiceKey('I can’t sing…')).toBe("i can't sing...");
    expect(voiceKey('Tap, tap, tap!.')).toBe('tap, tap, tap!');
    expect(voiceKey('Yes!')).not.toBe(voiceKey('Yes.'));
  });
  it('wordKey strips the punctuation around one word only', () => {
    expect(wordKey('"Do')).toBe('do');
    expect(wordKey('can’t,')).toBe("can't");
    expect(wordKey('tash-iz')).toBe('tash-iz');
    expect(wordKey('two words')).toBe('');
  });
  it('the hash is stable and changes with any part of the line', () => {
    const e = { speaker: 'narrator', model: 'eleven_multilingual_v2', voice: 'cgSgspJ2msm6clMCkdW9', settings: {}, audio: 'Yes!' };
    expect(voiceHash(e)).toBe(voiceHash({ ...e }));
    expect(voiceHash(e)).toMatch(/^[0-9a-f]{16}$/);
    expect(voiceHash(e)).toBe('55fb1720f0aecd26'); // the file public/voice/55fb1720f0aecd26.mp3 ("Yes!", Jessica)
    for (const k of ['speaker', 'model', 'voice', 'audio']) expect(voiceHash({ ...e, [k]: `${e[k]}x` })).not.toBe(voiceHash(e));
    expect(voiceHash({ ...e, settings: { speed: 0.9 } })).not.toBe(voiceHash(e));
  });
});

describe('lookup', () => {
  const u = (h) => `/voice/${h}.mp3`;
  it('a whole line, one word, a grapheme clip', () => {
    expect(voice.clipsFor('Read it.')).toEqual([u('aaaaaaaaaaaaaaa1')]);
    expect(voice.clipsFor('Dog,')).toEqual([u('ddddddddddddddd1')]);
    expect(voice.clipsFor('shhh', { clip: 'g:sh' })).toEqual([u('eeeeeeeeeeeeeee1')]);
  });
  it('the asked speaker first, else the narrator, else whoever recorded it', () => {
    expect(voice.clipsFor('Tap it!')).toEqual([u('aaaaaaaaaaaaaaa3')]);
    expect(voice.clipsFor('Tap it!', { speaker: 'unicorn' })).toEqual([u('bbbbbbbbbbbbbbb3')]);
    expect(voice.clipsFor('I am the Muddler. I nap in a pan!')).toEqual([u('ccccccccccccccc1')]);
  });
  it('a composed line plays its recorded pieces in a row', () => {
    expect(voice.clipsFor('Read it. Now make mat!')).toEqual([u('aaaaaaaaaaaaaaa1'), u('aaaaaaaaaaaaaaa2')]);
    expect(voice.clipsFor('a bug is a little crawly insect It is funny because the bug is telling you not to bug it.'))
      .toEqual([u('fffffffffffffff1'), u('fffffffffffffff2')]);
    expect(voice.clipsFor('Tap, tap, tap!. 3 out of 7.')).toEqual([u('fffffffffffffff3'), u('fffffffffffffff4')]);
  });
  it('a sentence is never built from word clips; anything unrecorded is null', () => {
    expect(voice.clipsFor('dog dog')).toBeNull();
    expect(voice.clipsFor('Read it. Then jump!')).toBeNull();
    expect(voice.clipsFor('')).toBeNull();
  });
});

describe('playback', () => {
  it('say() plays the recording, not the device voice', async () => {
    audio.say('Read it.');
    await flush();
    expect(fetched).toEqual(['/voice/aaaaaaaaaaaaaaa1.mp3']);
    expect(ctx.sources).toHaveLength(1);
    expect(spoken).toHaveLength(0);
  });
  it('an unrecorded line falls back to the device voice, at once', () => {
    audio.say('Something nobody recorded');
    expect(spoken.map((s) => s.text)).toEqual(['Something nobody recorded']);
    expect(voice.voiceStats().misses).toContain('Something nobody recorded');
  });
  it('the parent switch "device" uses the device voice for everything', async () => {
    (await import('./settings.js')).saveSettings({ voice: 'device' });
    audio.say('Read it.');
    expect(spoken.map((s) => s.text)).toEqual(['Read it.']);
    expect(fetched).toHaveLength(0);
  });
  it('before the first tap (no running context) the device voice speaks', async () => {
    ctx.state = 'suspended';
    audio.say('Read it.');
    expect(spoken).toHaveLength(1);
  });
  it('sayAndWait resolves when the clip ends, not before', async () => {
    let done = false;
    audio.sayAndWait('Read it.').then(() => { done = true; });
    await flush();
    expect(ctx.sources[0].started).toBe(1);
    await vi.advanceTimersByTimeAsync(300);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(300);
    expect(done).toBe(true);
  });
  it('a composed line resolves after its last piece', async () => {
    let done = false;
    audio.sayAndWait('Read it. Now make mat!').then(() => { done = true; });
    await flush();
    await vi.advanceTimersByTimeAsync(600);
    await flush();
    expect(ctx.sources).toHaveLength(2);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(600);
    expect(done).toBe(true);
  });
  it('hush() stops the clip and resolves the waiting line', async () => {
    let done = false;
    audio.sayAndWait('Read it.').then(() => { done = true; });
    await flush();
    audio.hush();
    expect(ctx.sources[0].stopped).toBe(1);
    await vi.advanceTimersByTimeAsync(5);
    expect(done).toBe(true);
  });
  it('a new line cuts the one playing', async () => {
    audio.say('Read it.');
    await flush();
    audio.say('Tap it!');
    await flush();
    expect(ctx.sources[0].stopped).toBe(1);
    expect(ctx.sources[1].started).toBe(1);
  });
  it('a clip that will not load falls back to the device voice', async () => {
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 404 }));
    const p = audio.sayAndWait('Dog');
    await flush();
    expect(spoken.map((s) => s.text)).toEqual(['Dog']);
    spoken[0].onend();
    await p;
  });
  it('a file that stalls is asked for again, and the recording still plays', async () => {
    const ok = globalThis.fetch;
    let n = 0;
    globalThis.fetch = vi.fn((url) => (n++ ? ok(url) : new Promise(() => {}))); // the first request never answers
    audio.say('Dog');
    await vi.advanceTimersByTimeAsync(2600);
    expect(n).toBe(2);
    expect(ctx.sources.at(-1).started).toBe(1);
    expect(spoken).toHaveLength(0);
  });
  it('a stalled file does not stay silent for good: the next tap plays it', async () => {
    const ok = globalThis.fetch;
    globalThis.fetch = vi.fn(() => new Promise(() => {}));
    audio.say('Dog');
    await vi.advanceTimersByTimeAsync(5100);
    expect(spoken.map((s) => s.text)).toEqual(['Dog']); // this time the device voice says it
    globalThis.fetch = ok;
    const before = ctx.sources.length;
    audio.say('Dog');
    await flush();
    await vi.advanceTimersByTimeAsync(5);
    expect(ctx.sources.length).toBe(before + 1);
    expect(spoken).toHaveLength(1);
  });
});

describe('the generated index', () => {
  it('has a letter-sound clip for every grapheme taught in stages.json', async () => {
    const real = (await vi.importActual('./voice-index.json')).default ?? realIndex;
    if (!Object.keys(real.lines || {}).length) return; // no clips generated in this checkout
    const missing = [];
    for (const s of stagesData.stages) for (const g of s.graphemes) {
      const key = g === 'y-vowel' ? 'g:y-vowel-ee' : `g:${g}`;
      if (!real.lines[key]?.letters) missing.push(g);
    }
    expect(missing).toEqual([]);
  });
  it('every letter question says its question and its sound as recordings (games/HearPick.jsx)', async () => {
    const real = (await vi.importActual('./voice-index.json')).default ?? realIndex;
    if (!Object.keys(real.lines || {}).length) return;
    const { items } = (await vi.importActual('../gen/content.json')).default;
    const letters = items.filter((it) => it.game === 'hear-pick' && it.answer.length === 1);
    expect(letters.length).toBeGreaterThan(0);
    const said = (t) => real.lines[voiceKey(t)];
    expect(said('Which one says')).toBeTruthy();
    expect(letters.filter((it) => !said(it.say)).map((it) => it.id)).toEqual([]);
  });
});
