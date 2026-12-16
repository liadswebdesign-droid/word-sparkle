// Seeded randomness for the play engine: the same seed always gives the same numbers, so a round can be replayed and
// tested. Nothing in src/play/ calls Math.random().

/** A 32-bit number from a number or a string (FNV-1a). */
export function hashSeed(seed) {
  if (Number.isInteger(seed)) return seed >>> 0;
  let h = 2166136261;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
}

/** createRng(seed) -> () => a number in 0..1 (mulberry32). */
export function createRng(seed) {
  let a = hashSeed(seed);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A whole number 0 .. n-1. */
export const int = (rng, n) => Math.floor(rng() * n);
export const pick = (rng, list) => list[int(rng, list.length)];

export function shuffled(rng, list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = int(rng, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
