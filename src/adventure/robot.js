// A robot that plays the levels with world.js only, for the tests (levels.test.js). It tries small moves from copies of the
// world (cloneWorld) and follows the most promising one, so it finds a way where there is one. A fall ends a try: the way
// it finds never falls.
import { cloneWorld, step } from './world.js';

const MOVES = [];
for (const dir of [1, 0, -1]) {
  MOVES.push({ dir, hold: 0, ms: 150 });
  for (const hold of [60, 180, 340]) MOVES.push({ dir, hold, ms: hold === 60 ? 150 : hold });
}
const TICK_MS = 1000 / 120 + 1e-6;

/** Plays one move in w. Returns the last event of a kind that matters, or null. */
export function play(w, { dir, hold, ms }, input) {
  input.left = dir < 0;
  input.right = dir > 0;
  if (hold && !input.jump) input.presses++;
  input.jump = !!hold;
  let seen = null;
  for (let t = 0; t < ms; t += TICK_MS) {
    if (t >= hold) input.jump = false;
    step(w, input, TICK_MS);
    for (const e of w.events) if (e.type === 'fall' || e.type === 'spot' || e.type === 'exit' || e.type === 'back') seen = e;
    w.events.length = 0;
    if (seen) break;
  }
  return seen;
}

/** Lets her stand until she is back on the ground (after a fall, or in the middle of a jump). */
export function settle(w, input) {
  for (let k = 0; k < 120 && (w.me.carry || !w.me.ground); k++) play(w, { dir: k < 30 ? 0 : 1, hold: 0, ms: 100 }, input); // a mushroom throws her up again and again until she steers
}

function movesTo(s) {
  const moves = [];
  for (let x = s; x.from; x = x.from) moves.unshift(x.move);
  return moves;
}

/**
 * Finds a way to goal(w, event) from here. towards(w): bigger is better (default: to the right).
 * Returns { w, ms, moves } at the goal, or null when no way was found within `tries` moves.
 */
export function findWay(from, goal, { towards = (w) => w.me.x, tries = 60000 } = {}) {
  const start = { w: cloneWorld(from), input: { left: false, right: false, jump: false, presses: from.me.pressed }, ms: 0 };
  settle(start.w, start.input);
  const buckets = new Map(); // the score in steps of 40 px -> the states to go on from
  const seen = new Set();
  let best = -1e9;
  const put = (s) => {
    const { me, t } = s.w;
    const key = `${Math.round(me.x / 14)}|${Math.round(me.y / 22)}|${me.ground ? 'g' : Math.round(me.vy / 260)}|${Math.round(me.vx / 160)}|${Math.round(t * 5) % 40}`;
    if (seen.has(key)) return;
    seen.add(key);
    const b = Math.round(towards(s.w) / 40) - Math.floor(s.ms / 4000);
    if (!buckets.has(b)) buckets.set(b, []);
    buckets.get(b).push(s);
    if (b > best) best = b;
  };
  put(start);
  for (let n = 0; n < tries;) {
    while (best > -1e8 && !buckets.get(best)?.length) {
      buckets.delete(best);
      if (!buckets.size) return null;
      best = Math.max(...buckets.keys());
    }
    const s = buckets.get(best).pop();
    for (const move of MOVES) {
      if (move.hold && !s.w.me.ground && !s.w.me.coyote) { if (move.hold !== 340) continue; } // in the air only holding on matters
      n++;
      const w = cloneWorld(s.w);
      const input = { ...s.input };
      const e = play(w, move, input);
      const next = { w, input, ms: s.ms + move.ms, move, from: s };
      if (goal(w, e)) return { ...next, moves: movesTo(next) };
      if (e || w.me.carry) continue;
      put(next);
    }
  }
  return null;
}
