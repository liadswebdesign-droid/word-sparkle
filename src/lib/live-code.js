// Family and parent codes for live play (PLAN T5.1, app/docs/live.md). Pure and small: no Firebase here, so the
// parent screen and the tests can use it without the lazy chunk.
//
// A code is 12 symbols of Crockford base32 (0-9 and A-Z without I, L, O, U): 32^12 = 2^60 codes, shown as three groups
// of four, e.g. "ABCD-EFGH-JKMN" (a pattern, not a real code). Typing is forgiving: case, spaces and dashes are
// ignored, O reads as 0 and I or L as 1. A code is a capability: whoever holds the family code can join the family,
// whoever also holds the parent code can read progress. Neither is ever stored in the repo; the family's database key
// is a hash of the family code, so the code itself never appears in the database either.
import { sha256Hex } from './pin.js';

export const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const CODE_LEN = 12;
export const CODE_BITS = CODE_LEN * Math.log2(ALPHABET.length); // 60

const randomBytes = (n) => {
  const b = new Uint8Array(n);
  if (!globalThis.crypto?.getRandomValues) throw new Error('no secure random source');
  globalThis.crypto.getRandomValues(b);
  return b;
};

/** n random symbols of ALPHABET (each byte's low 5 bits: 256 is a multiple of 32, so every symbol is equally likely). */
export function randomSymbols(n, bytes = randomBytes(n)) {
  let s = '';
  for (let i = 0; i < n; i++) s += ALPHABET[bytes[i] & 31];
  return s;
}

/** A new family or parent code, already grouped for display. */
export const newCode = (bytes) => formatCode(randomSymbols(CODE_LEN, bytes));

/** What she typed -> the 12 bare symbols, or null when it cannot be a code. */
export function normalizeCode(input) {
  const s = String(input ?? '')
    .toUpperCase()
    .replace(/[\s\-_.]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  if (s.length !== CODE_LEN) return null;
  for (const ch of s) if (!ALPHABET.includes(ch)) return null;
  return s;
}

/** "ABCDEFGHJKMN" -> "ABCD-EFGH-JKMN" (any typed form is normalised first; null when it is not a code). */
export function formatCode(input) {
  const s = normalizeCode(input);
  return s ? `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}` : null;
}

/** The family's database key: "f" + 32 hex chars of SHA-256 over the normalised family code. */
export async function familyIdFor(code) {
  const s = normalizeCode(code);
  if (!s) return null;
  return 'f' + (await sha256Hex(`word-sparkle:family:v1:${s}`)).slice(0, 32);
}

/** The parent key stored (unreadable) under /families/{fid}/pkeys: 64 hex chars, bound to this family. */
export async function parentKeyFor(fid, parentCode) {
  const s = normalizeCode(parentCode);
  if (!s || !fid) return null;
  return sha256Hex(`word-sparkle:parent:v1:${fid}:${s}`);
}

/** A family-wide id for a girl: "k" + 16 lower-case base32 symbols (80 random bits). */
export const newKidId = (bytes) => 'k' + randomSymbols(16, bytes).toLowerCase();

export const FID_RE = /^f[0-9a-f]{32}$/;
export const KID_RE = /^k[0-9a-hjkmnp-tv-z]{16}$/;
