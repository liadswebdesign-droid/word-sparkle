// The adventure's world: running, jumping, flying and everything she can stand on. Pure: no page, no clock of its own.
//
//   const w = createWorld(level, { done, made, at });   one scene (level = content/adventure/levels1.json scenes[id])
//   step(w, input, dtMs)          moves the world on by fixed steps of 1/120 s; input = { left, right, jump, presses }
//   w.me                          { x, y (her feet), vx, vy, face, ground, ... }; w.seen = the same, smoothed between steps
//   w.events                      what happened since the caller last emptied it: [{ type, ... }] (sounds, dust, spots)
//   openSpot(w, id, made)         the spot is solved: the way is free, and the thing she made (things.js) is there
//
// Units are px of a world 800 high; y grows downwards; a ground line is the y of its top. step() changes w in place (no
// garbage while she runs); cloneWorld() copies it for a robot that tries things out (world.test.js).
//
// Nothing here can hurt her: a fall ends on a small cloud that carries her back to the last ground she stood on.
import { thingParts } from './things.js';

export const TICK = 1 / 120; // s
/** How she moves. A jump is JUMP² / 2G high: about 215 when the button is held, about 75 for a quick tap. */
export const TUNE = Object.freeze({
  run: 400, // px/s
  accel: 3000, // she is at full speed after 8 frames, and stops even sooner
  brake: 3800,
  airAccel: 2300,
  jump: 970,
  gravity: 2250, // on the way up, the button held
  cut: 3.1, // x gravity on the way up once she lets go
  hang: 0.55, // x gravity near the top of a held jump: a small float she can steer in
  hangBelow: 130, // px/s
  fall: 2800,
  maxFall: 1150,
  coyote: 0.11, // s: a jump still counts this long after she ran off a ledge
  buffer: 0.14, // s: a jump pressed this long before she lands counts as she lands
  bounce: 1290, // a mushroom
  climb: 330,
  flySpeed: 250,
  flyUp: 1500,
  flyDown: 1050,
  flyMax: 330,
});
export const HALF = 26; // half her width where she bumps into a wall
const FOOT = 16; // how far over an edge her foot still holds
const BOW = 44; // and on a boat she stops this far before its end
const STEP_UP = 16; // a kerb this low is no wall
const DEEP = 930; // below this she has fallen
const CARRY_S = 1.15; // the little cloud's way back
export const FLY_TOP = 150; // her feet, when she flies at the top and at the bottom
export const FLY_BOTTOM = 690;
const PICK = 62; // a star within this of her middle is hers
const TALL = 95; // her middle is this far above her feet

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const toward = (v, to, by) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));

/** Every thing she can stand on from above, with its place at time t (s). fixed: the ground itself. */
function platforms(level) {
  const out = [];
  for (const [x, y, w, look = 'wood'] of level.plats ?? []) out.push({ look, x, y, w });
  for (const m of level.movers ?? []) out.push({ look: 'leaf', dx: 0, dy: 0, ms: 4000, at: 0, ...m, moves: true });
  for (const s of level.swings ?? []) out.push({ look: 'swing', len: 300, deg: 28, ms: 3600, at: 0, ...s, swings: true });
  for (const s of level.sinks ?? []) out.push({ look: 'log', x: s[0], y: s[1], w: s[2], sinks: s[3] ?? 70 });
  return out;
}

/** Where a platform is at time t: [x, y] of its left end. A swing hangs from (x + w/2, y - len). */
export function platAt(p, t) {
  if (p.moves) {
    const k = 0.5 - 0.5 * Math.cos((2 * Math.PI * (t * 1000 + p.at)) / p.ms);
    return [p.x + p.dx * k, p.y + p.dy * k];
  }
  if (p.swings) {
    const a = swingAngle(p, t);
    return [p.x + p.len * Math.sin(a), p.y - p.len + p.len * Math.cos(a)];
  }
  return [p.x, p.y];
}
export const swingAngle = (p, t) => ((p.deg * Math.PI) / 180) * Math.sin((2 * Math.PI * (t * 1000 + p.at)) / p.ms);

/**
 * @param {object} level one scene's level
 * @param {object} [o]
 * @param {Array<{id: string, x: number}>} [o.spots] the scene's spots, in order
 * @param {string[]} [o.done] ids of the spots she has finished
 * @param {Object<string, {w: string, needs: string}>} [o.made] what she made at them
 * @param {number} [o.at] where she stands (x); default: the start of the scene
 * @param {boolean} [o.flying] she is in the air already
 * @param {boolean} [o.before] there is a scene behind this one: she may walk back into it
 * @param {number} [o.presses] input.presses as the scene begins: only later ones are jumps
 */
export function createWorld(level, { spots = [], done = [], made = {}, at, flying = false, before = false, presses = 0, tune = TUNE } = {}) {
  const x = at ?? level.start;
  const w = {
    level, tune, before,
    t: 0, acc: 0,
    ground: level.ground ?? [],
    plats: platforms(level),
    bounce: level.bounce ?? [],
    stars: level.stars ?? [],
    clouds: level.clouds ?? [],
    spots: spots.map((s) => ({ id: s.id, x: s.x, done: done.includes(s.id) })),
    things: {}, // spot id -> { w, parts: [...] } (things.js)
    taken: new Set(), // stars she has (till she leaves the scene)
    sunk: {}, // platform index -> how deep she has pushed it
    hold: false, // she is at a spot: her buttons rest
    mode: flying ? 'fly' : 'run',
    me: {
      x, y: 0, vx: 0, vy: 0, face: 1, ground: false, on: null, // on: what carries her ('g' | platform index | thing part)
      coyote: 0, buffer: 0, rising: false, boing: false, pressed: presses, climbing: false, hop: null, bumped: 0, met: -1,
      safe: { x, y: 0 }, carry: null,
    },
    seen: { x, y: 0 },
    events: [],
  };
  const g = groundUnder(w, x);
  w.me.y = flying ? 420 : g ?? 600;
  w.me.safe.y = g ?? 600;
  if (g === null && !flying) w.me.safe.x = level.start;
  w.prev = { x, y: w.me.y };
  w.seen.y = w.me.y;
  w.me.ground = !flying;
  w.me.on = flying ? null : 'g';
  for (const s of w.spots) if (s.done && made[s.id]) w.things[s.id] = makeThing(w, s.id, made[s.id]);
  return w;
}

/** A copy for the robot of the tests: the level is shared, everything that moves is not. */
export function cloneWorld(w) {
  const things = {};
  let { on } = w.me;
  for (const id in w.things) {
    const t = w.things[id];
    things[id] = { ...t, parts: t.parts.map((p) => ({ ...p })) };
    if (t.parts.includes(on)) on = things[id].parts[t.parts.indexOf(on)]; // she stands on the copy of it
  }
  return {
    ...w, me: { ...w.me, on, safe: { ...w.me.safe }, carry: w.me.carry && { ...w.me.carry } }, prev: { ...w.prev }, seen: { ...w.seen },
    spots: w.spots.map((s) => ({ ...s })), taken: new Set(w.taken), sunk: { ...w.sunk }, events: [], things,
  };
}

/** The ground's height at x, or null over a gap. */
export function groundUnder(w, x) {
  for (const [a, b, y] of w.ground) if (x >= a && x <= b) return y;
  return null;
}

const makeThing = (w, id, made) => ({ ...made, parts: thingParts(made, w.level.jobs?.[id] ?? null) });

/** The spot is solved: she may pass, and what she made stands there. */
export function openSpot(w, id, made) {
  const s = w.spots.find((q) => q.id === id);
  if (!s) return;
  s.done = true;
  w.hold = false;
  if (made) w.things[id] = makeThing(w, id, made);
}

/** The x she cannot pass yet: the first spot that is still to do. */
const stopAt = (w) => {
  for (const s of w.spots) if (!s.done) return s;
  return null;
};

export function step(w, input, dtMs) {
  w.acc = Math.min(w.acc + dtMs / 1000, 0.1); // a tab that slept does not run after the time it lost
  while (w.acc >= TICK) {
    w.acc -= TICK;
    w.prev.x = w.me.x;
    w.prev.y = w.me.y;
    tick(w, input);
  }
  const k = w.acc / TICK; // drawn between the last two ticks, so she glides on any screen
  w.seen.x = w.prev.x + (w.me.x - w.prev.x) * k;
  w.seen.y = w.prev.y + (w.me.y - w.prev.y) * k;
  return w;
}

const say = (w, type, more) => { w.events.push({ type, x: w.me.x, y: w.me.y, ...more }); };

function tick(w, input) {
  const { me } = w;
  w.t += TICK;
  moveThings(w);
  if (me.carry) return carryOn(w);
  if (w.mode === 'fly') return fly(w, input);
  return run(w, input);
}

// ---- running and jumping ------------------------------------------------------------------------------------------------
function run(w, input) {
  const { me, tune } = w;
  const dt = TICK;
  const still = w.hold;
  const dir = still ? 0 : (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const pressed = input.presses ?? 0;
  if (pressed !== me.pressed) {
    me.pressed = pressed;
    if (!still) me.buffer = tune.buffer;
  }
  const held = !still && !!input.jump;

  // what carries her takes her along
  const under = surfaceOf(w, me.on);
  if (me.ground && under) {
    me.x += under.mx;
    me.y = under.y;
  }

  // left and right: quick to start, quicker to stop or turn
  const want = dir * tune.run;
  const turning = dir !== 0 && Math.sign(me.vx) === -dir;
  const rate = me.ground ? (dir === 0 || turning ? tune.brake : tune.accel) : tune.airAccel * (dir === 0 ? 0.45 : 1);
  me.vx = toward(me.vx, want, rate * dt);
  if (dir) me.face = dir;

  // the spot ahead: she slows down softly and stands
  const stop = stopAt(w);
  if (stop && me.vx > 0 && me.x < stop.x + 1) me.vx = Math.min(me.vx, Math.max(0, (stop.x - me.x) * 9 + 14));

  me.x += me.vx * dt;
  if (me.ground && me.on?.kind === 'ferry') atTheBow(w);
  if (stop && me.x > stop.x) {
    me.x = stop.x;
    if (me.vx > 0) me.vx = 0;
  }
  if (me.hop) me.x = Math.min(me.x, me.hop.x); // up to the middle of the step, not past it
  walls(w);

  // a ladder or a rope she made: hold jump or walk at the wall to go up
  const rope = ropeHere(w);
  me.climbing = false;
  if (rope && !still && !(me.ground && me.y <= rope.top)) {
    if (held || dir > 0) {
      me.climbing = true;
      me.ground = false;
      me.on = null;
      me.vy = -tune.climb;
      me.buffer = 0;
    } else if (!me.ground && me.vy > 70) {
      me.climbing = true;
      me.vy = 70; // she slides down gently when she lets go
    }
  }

  // steps she made: she walks up them, hop by hop
  const stair = me.ground && dir > 0 ? stepAhead(w) : null;
  if (stair) {
    me.vy = -Math.sqrt(2 * tune.gravity * (me.y - stair.y + 26));
    me.hop = stair;
    me.ground = false;
    me.on = null;
    me.boing = true;
    say(w, 'jump');
  }

  // jumping
  me.coyote = me.ground ? tune.coyote : Math.max(0, me.coyote - dt);
  me.buffer = Math.max(0, me.buffer - dt);
  if (me.buffer > 0 && me.coyote > 0 && !me.climbing) {
    me.vy = -tune.jump;
    if (me.ground && under) me.vx += under.mx / dt; // off a moving thing she keeps its speed
    me.ground = false;
    me.on = null;
    me.rising = true;
    me.coyote = 0;
    me.buffer = 0;
    say(w, 'jump');
  }
  if (!me.ground && !me.climbing) {
    if (me.vy >= 0) me.rising = false;
    if (me.rising && !held) me.rising = false;
    let g = me.vy < 0 ? tune.gravity * (me.rising || me.boing ? 1 : tune.cut) : tune.fall;
    if (held && Math.abs(me.vy) < tune.hangBelow) g *= tune.hang;
    me.vy = Math.min(tune.maxFall, me.vy + g * dt);
  }
  const from = me.y;
  if (!me.ground) me.y += me.vy * dt;
  land(w, from, held);

  if (me.ground && me.on === 'g') {
    const g = w.ground.find(([a, b]) => me.x >= a + 46 && me.x <= b - 46);
    if (g) { me.safe.x = me.x; me.safe.y = g[2]; }
  }
  if (me.y > DEEP) {
    me.carry = { t: 0, fx: me.x, fy: DEEP, tx: me.safe.x, ty: me.safe.y };
    me.on = null;
    me.climbing = false;
    say(w, 'fall', { water: (w.level.water ?? []).some(([a, b]) => me.x > a - 40 && me.x < b + 40) });
    return;
  }
  pickStars(w);

  if (stop && !w.hold && me.ground && stop.x - me.x < 6) {
    w.hold = true;
    me.vx = 0;
    me.face = 1;
    say(w, 'spot', { id: stop.id });
  } else if (!w.hold && me.x >= w.level.exit) {
    w.hold = true;
    say(w, 'exit');
  } else if (me.x < w.level.back) {
    me.x = w.level.back;
    me.vx = Math.max(0, me.vx);
    if (w.before && !w.hold) {
      w.hold = true;
      say(w, 'back');
    }
  }
}

/** On a boat she runs no further than its bow while there is only water ahead; a jump still takes her off it. */
function atTheBow(w) {
  const { me } = w;
  const { x, w: wide, to } = me.on;
  const end = clamp(me.x, x - wide / 2, x + wide / 2 - (to - x > 4 ? BOW : 0)); // there: on to the bank
  if (end === me.x || groundNear(w, me.x, me.y) !== null) return;
  me.x = Math.abs(end - me.x) < 3 ? end : me.x + 3 * Math.sign(end - me.x); // a jump to the very end: back in small steps
  me.vx = 0;
}

/** The sides of higher ground. */
function walls(w) {
  const { me } = w;
  for (const [a, b, y] of w.ground) {
    if (me.y <= y + STEP_UP || me.x <= a - HALF || me.x >= b + HALF) continue;
    if (me.x < (a + b) / 2 && me.x - a < HALF + 40) me.x = a - HALF;
    else if (b - me.x < HALF + 40) me.x = b + HALF;
    else continue;
    me.vx = 0;
  }
}

/** Lands on the highest thing her feet passed in this tick, or walks off the one she stood on. */
function land(w, from, held) {
  const { me } = w;
  if (me.ground) {
    const s = surfaceOf(w, me.on);
    if (me.on === 'g') {
      const y = groundNear(w, me.x, me.y);
      if (y !== null) {
        me.y = y;
        for (let i = 0; i < w.bounce.length; i++) { // a mushroom throws her when she just walks onto it, too
          const [x, b, power] = w.bounce[i];
          if (Math.abs(me.x - x) < 30 && Math.abs(b - y) < 8 && Math.abs(me.vx) > 60) return boing(w, power ?? w.tune.bounce, held, i);
        }
        return;
      }
    } else if (s && me.x >= s.x0 - FOOT && me.x <= s.x1 + FOOT) {
      return;
    } else {
      const y = groundNear(w, me.x, me.y); // off a boat onto the bank, a few px up
      if (y !== null) {
        me.y = y;
        me.on = 'g';
        return;
      }
    }
    me.ground = false; // over the edge
    me.on = null;
    me.vy = 0;
  }
  if (me.vy < 0) return;
  let best = null;
  const over = (a, b, y) => me.x >= a - FOOT && me.x <= b + FOOT && from <= y + 3 && me.y >= y;
  for (const [a, b, y] of w.ground) if (over(a, b, y) && (!best || y < best.y)) best = { y, on: 'g' };
  for (let i = 0; i < w.plats.length; i++) {
    const s = surfaceOf(w, i);
    if (over(s.x0, s.x1, s.y) && (!best || s.y < best.y)) best = { y: s.y, on: i };
  }
  for (const id in w.things) {
    const { parts } = w.things[id];
    for (let k = 0; k < parts.length; k++) {
      const p = parts[k];
      if (p.kind === 'rope') continue;
      if (over(p.x - p.w / 2, p.x + p.w / 2, p.y) && (!best || p.y < best.y)) best = { y: p.y, on: p };
    }
  }
  for (let i = 0; i < w.bounce.length; i++) {
    const [x, y] = w.bounce[i];
    if (over(x - 62, x + 62, y - 62) && (!best || y - 62 < best.y)) best = { y: y - 62, boing: i };
  }
  if (!best) return;
  if (best.boing === undefined) me.y = best.y;
  if (best.boing !== undefined) return boing(w, w.bounce[best.boing][2] ?? w.tune.bounce, held, best.boing);
  if (best.on?.kind === 'spring') return boing(w, best.on.power, held);
  const fast = me.vy;
  me.vy = 0;
  me.ground = true;
  me.boing = false;
  me.hop = null;
  me.rising = false;
  me.on = best.on;
  say(w, 'land', { fast, i: typeof best.on === 'number' ? best.on : undefined });
}

/** Up she goes, a little higher with the jump button held. */
function boing(w, power, held, i) {
  const { me } = w;
  me.vy = -power * (held ? 1.08 : 1);
  me.ground = false;
  me.on = null;
  me.boing = true;
  me.hop = null;
  me.coyote = 0;
  say(w, 'bounce', { i });
}

/** The ground she walks on, kerbs up to STEP_UP included; null when she is past its end. */
function groundNear(w, x, y) {
  let best = null;
  for (const [a, b, g] of w.ground) if (x >= a - FOOT && x <= b + FOOT && Math.abs(g - y) <= STEP_UP && (best === null || g < best)) best = g;
  return best;
}

const S = { x0: 0, x1: 0, y: 0, mx: 0 }; // one object for all answers: step() makes no garbage
function surfaceOf(w, on) {
  if (on === null || on === 'g' || on === undefined) return null;
  if (typeof on === 'number') {
    const p = w.plats[on];
    const [x, y] = platAt(p, w.t);
    const still = !p.moves && !p.swings;
    S.x0 = x;
    S.x1 = x + p.w;
    S.y = y + (w.sunk[on] ?? 0);
    S.mx = still ? 0 : x - platAt(p, w.t - TICK)[0];
    return S;
  }
  S.x0 = on.x - on.w / 2;
  S.x1 = on.x + on.w / 2;
  S.y = on.y;
  S.mx = on.mx ?? 0;
  return S;
}

// ---- what moves by itself or under her ------------------------------------------------------------------------------------
function moveThings(w) {
  const { me } = w;
  for (let i = 0; i < w.plats.length; i++) {
    const p = w.plats[i];
    if (!p.sinks) continue;
    const down = w.sunk[i] ?? 0;
    if (me.ground && me.on === i) w.sunk[i] = Math.min(p.sinks, down + 46 * TICK);
    else if (down) w.sunk[i] = Math.max(0, down - 90 * TICK);
  }
  for (const id in w.things) {
    for (const p of w.things[id].parts) {
      p.mx = 0;
      if (p.kind === 'ferry') ferry(w, p);
      else if (p.kind === 'lift') lift(w, p);
    }
  }
}

/** A boat: with her on it, it sails the way she looks; without her it waits on her side of the water. */
function ferry(w, p) {
  const { me } = w;
  const riding = me.ground && me.on === p;
  const goal = (riding ? me.face > 0 : me.x > (p.from + p.to) / 2) ? p.to : p.from;
  const far = Math.abs(goal - p.x);
  p.v = toward(p.v ?? 0, Math.min(p.speed, far * 4 + 8), 600 * TICK);
  const x = toward(p.x, goal, p.v * TICK);
  p.mx = x - p.x;
  p.x = x;
}

/** A thing that lifts her: up with her on it, back down when she stands below. */
function lift(w, p) {
  const { me } = w;
  const riding = (me.ground && me.on === p) || (!me.ground && !me.carry && me.y < p.y && Math.abs(me.x - p.x) < p.w / 2 + FOOT); // a hop on it is no way off it
  const goal = riding ? p.top : me.y <= p.top + 30 ? p.top : p.base;
  p.v = toward(p.v ?? 0, Math.min(p.speed, Math.abs(goal - p.y) * 5 + 8), 700 * TICK);
  p.y = toward(p.y, goal, p.v * TICK);
}

/** The next step of the stairs she made, right in front of her; from the last one, the top of the wall. */
function stepAhead(w) {
  const { me } = w;
  if (me.on?.kind === 'step') {
    const g = w.ground.find(([a, , y]) => a - me.x > 0 && a - me.x <= HALF + 2 && me.y - y > 8 && me.y - y < 110);
    if (g) return { x: g[0] + 30, y: g[2] };
  }
  for (const id in w.things) {
    for (const p of w.things[id].parts) {
      if (p.kind === 'step' && p !== me.on && me.x > p.x - p.w / 2 - 14 && me.x < p.x && me.y - p.y > 8 && me.y - p.y < 110) return p;
    }
  }
  return null;
}

function ropeHere(w) {
  const { me } = w;
  for (const id in w.things) {
    for (const p of w.things[id].parts) {
      if (p.kind === 'rope' && Math.abs(me.x - p.x) < p.w / 2 && me.y > p.top && me.y <= p.base + 4) return p;
    }
  }
  return null;
}

// ---- the small cloud that brings her back -----------------------------------------------------------------------------------
function carryOn(w) {
  const { me } = w;
  const c = me.carry;
  c.t += TICK;
  const k = Math.min(1, c.t / CARRY_S);
  const e = k * k * (3 - 2 * k);
  me.x = c.fx + (c.tx - c.fx) * e;
  me.y = c.fy + (c.ty - c.fy) * e - Math.sin(Math.PI * k) * 190;
  me.vx = me.vy = 0;
  if (k < 1) return;
  me.carry = null;
  me.x = c.tx;
  me.y = c.ty;
  me.ground = true;
  me.on = 'g';
  me.buffer = 0;
  me.boing = false; // a mushroom threw her before she fell
  me.hop = null;
  say(w, 'back-on-ground');
}

// ---- flying: hold to rise, let go to sink --------------------------------------------------------------------------------------
function fly(w, input) {
  const { me, tune } = w;
  const dt = TICK;
  const up = !w.hold && !!input.jump;
  me.ground = false;
  me.on = null;
  me.bumped = Math.max(0, me.bumped - dt);
  const stop = stopAt(w);
  const cruise = w.hold ? 0 : tune.flySpeed * (input.right ? 1.25 : input.left ? 0.7 : 1);
  me.vx = toward(me.vx, cruise, (me.bumped ? 260 : 900) * dt);
  if (stop && me.vx > 0) me.vx = Math.min(me.vx, Math.max(0, (stop.x - me.x) * 3 + 10));
  if (w.hold) me.vy = toward(me.vy, (430 + 14 * Math.sin(w.t * 2.2) - me.y) * 3, 1500 * dt);
  else me.vy = clamp(me.vy + (up ? -tune.flyUp : tune.flyDown) * dt, -tune.flyMax, tune.flyMax * 0.85);
  // the sky has a soft roof and a soft floor
  if (me.y < FLY_TOP + 60 && me.vy < 0) me.vy = Math.max(me.vy, -(me.y - FLY_TOP) * 5);
  if (me.y > FLY_BOTTOM - 60 && me.vy > 0) me.vy = Math.min(me.vy, (FLY_BOTTOM - me.y) * 5);
  me.x += me.vx * dt;
  me.y = clamp(me.y + me.vy * dt, FLY_TOP, FLY_BOTTOM);
  me.face = 1;
  if (!me.bumped) {
    for (let i = 0; i < w.clouds.length; i++) {
      const [x, y, r, kind = 'soft'] = w.clouds[i];
      const dx = me.x - x;
      if (i === me.met) { // a cloud throws her once, then lets her through: nobody is stuck behind one
        if (Math.abs(dx) > r + 400) me.met = -1;
        continue;
      }
      const dy = me.y - TALL - y;
      if (dx * dx + (dy * dy) * 1.7 > (r + 34) * (r + 34)) continue;
      const below = dy > 0;
      me.vy = below ? 330 : -430;
      me.vx = dx < 0 ? -150 : me.vx + 60;
      me.bumped = 0.55;
      me.met = i;
      say(w, 'puff', { i, kind });
      break;
    }
  }
  if (stop && me.x > stop.x) me.x = stop.x;
  pickStars(w);
  if (stop && !w.hold && stop.x - me.x < 8) {
    w.hold = true;
    say(w, 'spot', { id: stop.id });
  } else if (!w.hold && me.x >= w.level.exit) {
    w.hold = true;
    say(w, 'exit');
  }
}

/** From the ground onto what she typed (s-fly). */
export function takeOff(w) {
  w.mode = 'fly';
  w.me.vy = -300;
  w.me.vx = 120;
  w.me.ground = false;
  w.me.on = null;
}

function pickStars(w) {
  const { me } = w;
  for (let i = 0; i < w.stars.length; i++) {
    const [x, y] = w.stars[i];
    if (Math.abs(x - me.x) > PICK || Math.abs(y - (me.y - TALL)) > PICK + 30 || w.taken.has(i)) continue;
    w.taken.add(i);
    w.events.push({ type: 'star', i, x, y });
  }
}
