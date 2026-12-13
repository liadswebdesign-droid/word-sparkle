// Order of choices and scramble tiles. Pure (pass `random` in tests).

let lastAnswerPos = -1; // where the right answer sat on the previous item: never the same spot twice in a row

/** Shuffled copy of `list`; the element at `answerIndex` does not land where the last item's answer did. */
export function arrange(list, answerIndex, { random = Math.random, avoid = lastAnswerPos } = {}) {
  const order = list.map((_, i) => i);
  for (let tries = 0; tries < 20; tries++) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    if (list.length < 2 || answerIndex < 0 || order.indexOf(answerIndex) !== avoid) break;
  }
  if (answerIndex >= 0) lastAnswerPos = order.indexOf(answerIndex);
  return order.map((i) => list[i]);
}

// Mild words a scramble must never spell by accident (PLAN T3.5 blocklist). Real words are checked separately.
export const RUDE = new Set(['poo', 'pee', 'butt', 'fart', 'crap', 'damn', 'hell', 'ass', 'tit', 'sex', 'fat', 'dum', 'dumb', 'kill', 'die', 'dead', 'gun', 'puke', 'snot']);

/**
 * Scramble tiles: a shuffled copy of tiles ([{ text }]) whose joined letters are not the answer, not a real word
 * (isReal) and not rude. Falls back to any order that is not the answer; with one tile there is nothing to shuffle.
 */
export function scramble(tiles, answer, { isReal = () => false, random = Math.random } = {}) {
  if (tiles.length < 2) return tiles.slice();
  const target = String(answer).toLowerCase();
  const join = (ts) => ts.map((t) => t.text).join('').toLowerCase();
  const bad = (w) => w === target || RUDE.has(w) || isReal(w);
  let fallback = null;
  for (let tries = 0; tries < 60; tries++) {
    const out = tiles.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    const w = join(out);
    if (!bad(w)) return out;
    if (w !== target && !RUDE.has(w)) fallback ??= out;
  }
  return fallback ?? [...tiles.slice(1), tiles[0]];
}
