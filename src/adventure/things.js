// What a typed thing DOES in the world, as plain parts the physics knows (world.js). The spell book (words.json) says what
// a word is good for (`does`); this file says how: a bridge lies over the river, a boat sails, a ladder is climbed.
//
// A part: { kind, x (its middle), y (its top), w, ... }
//   span    she walks on it                    ferry   it carries her over and waits for her on her side
//   step    one stair                          lift    it goes up with her
//   rope    hold jump, or walk at the wall, to climb it          spring  it throws her up
// A word without its own way gets the first one of its need, so every word of the spell book works.
export const WAYS = Object.freeze({
  cross: {
    ferry: null,
    span: ['bridge', 'log', 'plank', 'board', 'tree', 'trunk', 'ladder', 'rope', 'vine', 'zipline', 'ramp', 'tunnel', 'crane', 'straw', 'road', 'path', 'rainbow', 'ice', 'pole', 'wood', 'branch', 'stick', 'table'],
    stones: ['stone', 'rock', 'step', 'block', 'box', 'lily'],
    spring: ['spring', 'trampoline', 'frog', 'kangaroo'],
  },
  climb: {
    lift: null,
    rope: ['ladder', 'rope', 'vine', 'net', 'beanstalk', 'tree', 'hook', 'string', 'pole', 'plant'],
    stairs: ['stair', 'staircase', 'stairs', 'step', 'escalator', 'box', 'block', 'brick', 'rock', 'stone', 'hill', 'mountain', 'ramp', 'chair', 'table', 'crate', 'pillow', 'book'],
    spring: ['trampoline', 'spring', 'frog', 'kangaroo', 'pogo'],
  },
});

/** The way a word does a job: 'ferry', 'rope', ... or null when the job moves nothing she stands on. */
export function wayOf(w, needs) {
  const ways = WAYS[needs];
  if (!ways) return null;
  const has = (k) => ways[k]?.includes(w) || ways[k]?.includes(w.replace(/s$/, ''));
  const own = Object.keys(ways).find(has);
  return own ?? Object.keys(ways)[0];
}

/**
 * @param {{w: string, needs: string}} made
 * @param {object|null} job where the spot does its job (the level's `jobs[spot id]`):
 *   cross { x0, x1, y }: the two banks; climb { x, y, top }: the foot of the wall and its top
 */
export function thingParts(made, job) {
  const way = wayOf(made.w, made.needs);
  if (!way || !job) return [];
  if (made.needs === 'cross') {
    const { x0, x1, y } = job;
    const mid = (x0 + x1) / 2;
    if (way === 'span') return [{ kind: 'span', x: mid, y, w: x1 - x0 + 60 }];
    if (way === 'spring') return [{ kind: 'spring', x: mid, y: y + 20, w: 200, power: 1150 }];
    if (way === 'stones') {
      const n = Math.max(2, Math.round((x1 - x0) / 190));
      return Array.from({ length: n }, (_, i) => ({ kind: 'span', x: x0 + ((i + 0.5) * (x1 - x0)) / n, y: y + (i % 2 ? 0 : 10), w: 112 }));
    }
    return [{ kind: 'ferry', x: x0 + 118, y: y + 6, w: 220, from: x0 + 118, to: x1 - 118, speed: 300 }];
  }
  const { x, y, top } = job;
  if (way === 'rope') return [{ kind: 'rope', x: x - 60, w: 130, top, base: y }];
  if (way === 'spring') return [{ kind: 'spring', x: x - 110, y: y - 34, w: 170, power: Math.sqrt(2 * 2250 * (y - top) * 1.25) }];
  if (way === 'stairs') {
    const n = Math.ceil((y - top) / 95);
    return Array.from({ length: n - 1 }, (_, i) => ({ kind: 'step', x: x - 50 - (n - 2 - i) * 92, y: y - ((i + 1) * (y - top)) / n, w: 100 }));
  }
  return [{ kind: 'lift', x: x - 112, y: y - 14, w: 170, top, base: y - 14, speed: 300 }];
}
