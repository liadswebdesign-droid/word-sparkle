// Parent PIN: 4 digits, stored as ws:pin = {salt, hash} where hash = hex SHA-256 of "<salt>:<pin>". The PIN itself is
// never stored or shown. Hashing uses SubtleCrypto; a page opened over plain http on the LAN (dev on the tablet) has
// no crypto.subtle, so a small pure-JS SHA-256 gives the same digest there (tested against SubtleCrypto).
// Wrong tries: every third wrong PIN in a row locks the pad for longer each time (30 s, 2 min, then 10 min), stored so
// a reload does not reset it, so a 7-year-old cannot walk through all 10,000 PINs. "I forgot" asks a two-digit times
// two-digit sum (easy for an adult, out of reach for a grade-1 child) and then lets the parent set a new PIN.
import { get, set, remove } from './store.js';

export const PIN_LENGTH = 4;
export const isPinShape = (pin) => typeof pin === 'string' && new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin);

// ---- SHA-256 ------------------------------------------------------------------------------------------------------
const toHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

// shortcut: a compact FIPS 180-4 SHA-256 for the no-SubtleCrypto case only; inputs here are a few dozen bytes.
const K = Uint32Array.from(
  '428a2f98 71374491 b5c0fbcf e9b5dba5 3956c25b 59f111f1 923f82a4 ab1c5ed5 d807aa98 12835b01 243185be 550c7dc3 72be5d74 80deb1fe 9bdc06a7 c19bf174 e49b69c1 efbe4786 0fc19dc6 240ca1cc 2de92c6f 4a7484aa 5cb0a9dc 76f988da 983e5152 a831c66d b00327c8 bf597fc7 c6e00bf3 d5a79147 06ca6351 14292967 27b70a85 2e1b2138 4d2c6dfc 53380d13 650a7354 766a0abb 81c2c92e 92722c85 a2bfe8a1 a81a664b c24b8b70 c76c51a3 d192e819 d6990624 f40e3585 106aa070 19a4c116 1e376c08 2748774c 34b0bcb5 391c0cb3 4ed8aa4a 5b9cca4f 682e6ff3 748f82ee 78a5636f 84c87814 8cc70208 90befffa a4506ceb bef9a3f7 c67178f2'
    .split(' ')
    .map((h) => parseInt(h, 16)),
);
export function sha256Js(bytes) {
  const len = bytes.length;
  const padded = new Uint8Array(((len + 9 + 63) >> 6) << 6);
  padded.set(bytes);
  padded[len] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor((len * 8) / 2 ** 32));
  view.setUint32(padded.length - 4, (len * 8) >>> 0);
  const h = Uint32Array.from([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
  }
  const out = new Uint8Array(32);
  const ov = new DataView(out.buffer);
  h.forEach((x, i) => ov.setUint32(i * 4, x));
  return out;
}

export async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const subtle = globalThis.crypto?.subtle;
  if (subtle) return toHex(new Uint8Array(await subtle.digest('SHA-256', bytes)));
  return toHex(sha256Js(bytes));
}

const newSalt = () => {
  const b = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(b);
  else for (let i = 0; i < b.length; i++) b[i] = Math.floor(Math.random() * 256);
  return toHex(b);
};

/** {salt, hash} for a PIN; pure apart from the random salt (pass one to test). */
export async function hashPin(pin, salt = newSalt()) {
  return { salt, hash: await sha256Hex(`${salt}:${pin}`) };
}
export async function verifyPin(pin, record) {
  if (!record || typeof record.salt !== 'string' || typeof record.hash !== 'string') return false;
  return (await sha256Hex(`${record.salt}:${pin}`)) === record.hash;
}

// ---- stored PIN ---------------------------------------------------------------------------------------------------
export const hasPin = () => {
  const r = get('pin', null);
  return !!(r && typeof r.hash === 'string' && typeof r.salt === 'string');
};
export async function setPin(pin) {
  if (!isPinShape(pin)) throw new Error('PIN must be 4 digits');
  set('pin', await hashPin(pin));
  remove('pin-lock');
}

// ---- lockout ------------------------------------------------------------------------------------------------------
const FREE_TRIES = 3;
const LOCK_STEPS = [30 * 1000, 2 * 60 * 1000, 10 * 60 * 1000];
const LOCK_FORGET = 24 * 60 * 60 * 1000; // a day with no wrong tries clears the count
export const lockAfter = (fails) => (fails > 0 && fails % FREE_TRIES === 0 ? LOCK_STEPS[Math.min(fails / FREE_TRIES, LOCK_STEPS.length) - 1] : 0);
function lockState(now) {
  const s = get('pin-lock', null);
  const ok = s && Number.isFinite(s.fails) && Number.isFinite(s.until) && Number.isFinite(s.last);
  return ok && now - s.last < LOCK_FORGET ? s : { fails: 0, until: 0, last: 0 };
}
/** Milliseconds until the pad opens again (0 = open). A clock moved back past the last try opens it. */
export function lockedFor(now = Date.now()) {
  const s = lockState(now);
  return now < s.last ? 0 : Math.max(0, s.until - now);
}
function record(right, now) {
  if (right) return remove('pin-lock');
  const fails = lockState(now).fails + 1;
  const lock = lockAfter(fails);
  set('pin-lock', { fails, until: lock ? now + lock : 0, last: now });
}

/** True when the PIN is right. Refuses (without counting) while locked; counts a wrong try. */
export async function checkPin(pin, now = Date.now()) {
  if (lockedFor(now) > 0) return false;
  const right = await verifyPin(pin, get('pin', null));
  record(right, now);
  return right;
}

// ---- "I forgot" ---------------------------------------------------------------------------------------------------
// 13..29 without round tens: answers 169..841, always three digits. A new question after every wrong answer.
const GATE_NUMS = Array.from({ length: 17 }, (_, i) => 13 + i).filter((n) => n % 10);
export function makeGate(random = Math.random) {
  const one = () => GATE_NUMS[Math.min(GATE_NUMS.length - 1, Math.floor(random() * GATE_NUMS.length))];
  return { a: one(), b: one() };
}
/** Shares the lockout with the PIN, so guessing answers is as slow as guessing PINs. */
export function checkGate(gate, answer, now = Date.now()) {
  if (lockedFor(now) > 0) return false;
  const right = Number(answer) === gate.a * gate.b;
  record(right, now);
  return right;
}
