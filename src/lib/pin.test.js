import { describe, expect, it } from 'vitest';
import { checkGate, checkPin, hasPin, hashPin, lockAfter, lockedFor, makeGate, setPin, sha256Hex, sha256Js, verifyPin } from './pin.js';
import { get } from './store.js';

const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const enc = (s) => new TextEncoder().encode(s);

describe('pin hashing', () => {
  it('the pure-JS SHA-256 matches known vectors and SubtleCrypto', async () => {
    expect(hex(sha256Js(enc('')))).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(hex(sha256Js(enc('abc')))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    for (const s of ['salt:1234', 'x'.repeat(55), 'x'.repeat(64), 'x'.repeat(130)]) {
      const subtle = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', enc(s))));
      expect(hex(sha256Js(enc(s)))).toBe(subtle);
    }
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('hashes with a salt and verifies only the right PIN', async () => {
    const r = await hashPin('4821', 'aa'.repeat(16));
    expect(r.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(r.hash).not.toContain('4821');
    expect(await verifyPin('4821', r)).toBe(true);
    expect(await verifyPin('4822', r)).toBe(false);
    expect(await verifyPin('4821', null)).toBe(false);
    const other = await hashPin('4821', 'bb'.repeat(16));
    expect(other.hash).not.toBe(r.hash); // the salt changes the hash
  });

  it('stores only {salt, hash}, never the PIN', async () => {
    expect(hasPin()).toBe(false);
    await setPin('2580');
    expect(hasPin()).toBe(true);
    const stored = get('pin');
    expect(Object.keys(stored).sort()).toEqual(['hash', 'salt']);
    expect(JSON.stringify(stored)).not.toContain('2580');
    await expect(setPin('12a4')).rejects.toThrow();
  });

  it('locks after every third wrong try, longer each time; the right PIN clears it', async () => {
    await setPin('2580');
    const t = 1_000_000_000_000;
    expect(await checkPin('0000', t)).toBe(false);
    expect(await checkPin('1111', t + 1)).toBe(false);
    expect(lockedFor(t + 2)).toBe(0);
    expect(await checkPin('2222', t + 2)).toBe(false);
    expect(lockedFor(t + 3)).toBe(30 * 1000 - 1);
    expect(await checkPin('2580', t + 1000)).toBe(false); // refused while locked, even the right one
    expect(await checkPin('2580', t + 31 * 1000)).toBe(true);
    expect(lockedFor(t + 31 * 1000)).toBe(0);
    expect(lockAfter(6)).toBe(2 * 60 * 1000);
    expect(lockAfter(9)).toBe(10 * 60 * 1000);
  });

  it('"I forgot" asks a three-digit product and shares the lockout', () => {
    const g = makeGate(() => 0.5);
    expect(g.a * g.b).toBeGreaterThanOrEqual(169);
    expect(checkGate(g, String(g.a * g.b + 1), 5e12)).toBe(false);
    expect(checkGate(g, String(g.a * g.b), 5e12 + 1)).toBe(true);
  });
});
