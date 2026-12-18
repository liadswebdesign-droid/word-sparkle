// Which variant of a puzzle she gets. seed: any whole number (the engine counts her plays and which girl it is), so that a
// second play and the two sisters meet different ones; without a seed it is a lucky dip.
export function pickVariant(variants, seed) {
  const n = variants.length;
  const k = Number.isInteger(seed) ? seed : Math.floor(Math.random() * n);
  return variants[((k % n) + n) % n];
}
