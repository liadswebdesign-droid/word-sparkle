// Draws the world, once a frame, by moving elements that are already on the page (World.jsx): transforms and opacity only,
// no layout, no render. Every number it moves by comes from world.js; the sounds and the small bursts start here too.
//
//   const v = createView({ world, els, input, look, reduced, onEvent });
//   v.start() / v.stop()
//   v.lift(y | null)     the panel with the keys is open: her feet go to this height of the screen (world px)
//   v.size(scale, w)     the screen changed
//   v.dust(x, y, n)  v.burst(x, y, n)   small clouds, small twinkles
import { play } from '../lib/sfx.js';
import { platAt, step, swingAngle } from './world.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/** x inside one tile, also left of the start (there % alone moves the background off the left edge). */
export const wrap = (x, tile) => ((x % tile) + tile) % tile;
/** How far to go towards a goal in dt so that the way feels the same at 60 and at 120 pictures a second. */
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const REST = 430; // her feet are never higher on the screen than this, so there is room above her
const PET_BACK = 118; // how far behind her the pet runs
const PATH_STEP = 7;
const ASIDE = 0.13; // with the keys open she stands left of the middle: what is in her way, and the ideas, are beside her

/** A picture that is mirrored to turn: a small squeeze, then the other side. It never gets thin: that looks like a paper card. */
export const mirrored = (f) => Math.sign(f || 1) * (0.84 + 0.16 * Math.min(1, Math.abs(f)));

export function createView({ world: w, els, input, tiles, reduced = false, onEvent }) {
  const cam = { x: 0, y: 0, look: 0, w: 1280, set: false };
  const her = { phase: 0, look: w.me.face, lean: 0, sq: 1, sqv: 0, bob: 0, legL: 0, legR: 0, liftL: 0, liftR: 0 };
  const pet = { x: w.me.x - PET_BACK, y: w.me.y, flip: 1, phase: 0, air: 0 };
  const path = [{ x: pet.x, y: pet.y, g: true }, { x: w.me.x, y: w.me.y, g: true }];
  let raf = 0;
  let last = 0;
  let lifted = null;
  let star = 0;
  let starAt = -9;
  let dustAt = 0;
  let puffNo = 0;
  let bitNo = 0;
  const end = w.ground.length ? Math.max(...w.ground.map((g) => g[1])) : w.level.exit;
  const right = w.level.end ?? (w.mode === 'fly' || w.level.clouds?.length ? w.level.exit + 900 : end);
  const actors = els.actors; // [{ el, x, w, far, set(t), on }]: what moves or twinkles only while it is in sight

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const ms = last ? Math.min(50, now - last) : 16;
    last = now;
    tick(ms);
  }
  function tick(ms) {
    step(w, input, ms);
    if (w.events.length) for (const e of w.events.splice(0)) happened(e);
    draw(ms / 1000);
  }

  // ---- what happened in this step ---------------------------------------------------------------------------------------
  function happened(e) {
    if (e.type === 'jump') {
      play('adv-jump');
      her.sqv = 5.2;
      dust(e.x, e.y, 3);
    } else if (e.type === 'land') {
      her.sqv = -clamp(e.fast / 130, 1.5, 7.5);
      if (e.fast > 350) { play('adv-land'); dust(e.x, e.y, e.fast > 800 ? 6 : 4); }
    } else if (e.type === 'bounce') {
      play('adv-boing');
      her.sqv = 9;
      dust(e.x, e.y, 3);
      els.bounce[e.i]?.animate([{ transform: 'scale(1.16, 0.6)' }, { transform: 'scale(0.9, 1.14)', offset: 0.35 }, { transform: 'scale(1.04, 0.95)', offset: 0.65 }, { transform: 'none' }], { duration: 460, easing: 'ease-out' });
    } else if (e.type === 'star') {
      star = w.t - starAt < 1.6 ? Math.min(star + 1, 7) : 0; // stars in a row climb a little tune
      starAt = w.t;
      play(`adv-star-${star}`);
      const el = els.stars[e.i];
      if (el) el.style.visibility = 'hidden';
      burst(e.x, e.y, 5);
    } else if (e.type === 'fall') {
      play(e.water ? 'adv-splash' : 'adv-whoosh');
      setTimeout(() => play('adv-giggle'), 260);
      if (e.water) burst(e.x, 660, 6, 'drop');
    } else if (e.type === 'puff') {
      play('adv-puff');
      const el = els.clouds[e.i];
      el?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18, 0.8)', offset: 0.2 }, { transform: 'scale(0.94, 1.08)', offset: 0.5 }, { transform: 'scale(1)' }], { duration: 520, easing: 'ease-out' });
      her.sqv = -5;
      dust(e.x, e.y - 60, 4);
    }
    onEvent(e);
  }

  // ---- small clouds and twinkles: a few elements used again and again --------------------------------------------------------
  function dust(x, y, n) {
    if (reduced) return;
    for (let i = 0; i < n; i++) {
      const el = els.puffs[puffNo++ % els.puffs.length];
      const side = (i / Math.max(1, n - 1) - 0.5) * 2 || 0;
      const at = (dx, dy, k) => `translate3d(${x + dx}px, ${y + dy}px, 0) scale(${k})`;
      el.animate([{ transform: at(side * 14, -8, 0.5), opacity: 0.85 }, { transform: at(side * 58, -22 - (i % 2) * 14, 1.25), opacity: 0 }], { duration: 380 + (i % 3) * 70, easing: 'cubic-bezier(.2,.7,.3,1)' });
    }
  }
  function burst(x, y, n, kind = '') {
    for (let i = 0; i < n; i++) {
      const el = els.bits[bitNo++ % els.bits.length];
      el.className = `adv-bit ${kind}`;
      const a = (Math.PI * 2 * i) / n - Math.PI / 2 + (kind === 'drop' ? 0 : 0.3);
      const d = reduced ? 26 : 58 + (i % 3) * 16;
      const up = kind === 'drop' ? -90 : 0;
      el.animate([
        { transform: `translate3d(${x}px, ${y}px, 0) scale(0.4)`, opacity: 1 },
        { transform: `translate3d(${x + Math.cos(a) * d}px, ${y + Math.sin(a) * d + up}px, 0) scale(1)`, opacity: 1, offset: 0.55 },
        { transform: `translate3d(${x + Math.cos(a) * d * 1.2}px, ${y + Math.sin(a) * d * 1.2 + 24}px, 0) scale(0.2)`, opacity: 0 },
      ], { duration: 560, easing: 'cubic-bezier(.2,.7,.3,1)' });
    }
  }

  // ---- the picture of this moment ------------------------------------------------------------------------------------------------
  function draw(dt) {
    const { x, y } = w.seen;
    camera(dt, x, y);
    const sx = cam.x;
    els.cam.style.transform = `translate3d(${-sx}px, ${-cam.y}px, 0)`;
    const k = reduced ? 0.04 : 1;
    els.far.style.transform = `translate3d(${-wrap(sx * 0.14 * k, tiles.far)}px, ${-Math.max(0, cam.y) * 0.12}px, 0)`;
    els.near.style.transform = `translate3d(${-wrap(sx * 0.42 * k, tiles.near)}px, ${-cam.y * 0.5}px, 0)`;
    if (els.dark) els.dark.style.transform = `translate3d(${x - sx}px, ${y - cam.y - 100}px, 0)`;
    puppet(dt, x, y);
    follow(dt, x, y);
    for (let i = 0; i < actors.length; i++) {
      const a = actors[i];
      const on = a.x + a.w > sx - 260 && a.x < sx + cam.w + 260;
      if (on !== a.on) {
        a.on = on;
        a.el.classList.toggle('is-near', on);
      }
      if (on && a.set) a.set(a.el, w.t);
    }
  }

  function camera(dt, x, y) {
    const { me } = w;
    const wantLook = lifted !== null ? cam.w * ASIDE : me.face * cam.w * 0.07 + me.vx * 0.12;
    cam.look += (wantLook - cam.look) * ease(lifted !== null ? 4 : 2.4, dt);
    const tx = clamp(x - cam.w * (w.mode === 'fly' ? 0.34 : 0.45) + cam.look, -300, Math.max(0, right - cam.w));
    const ty = lifted !== null ? y - lifted : w.mode === 'fly' ? 0 : Math.min(0, y - REST);
    if (!cam.set) {
      cam.x = tx;
      cam.y = ty;
      cam.set = true;
      return;
    }
    cam.x += (tx - cam.x) * ease(7, dt);
    cam.y += (ty - cam.y) * ease(lifted !== null ? 5 : 4.5, dt);
  }

  /** Her body: the two legs swing about the hips, the rest of her leans, bobs and squashes. */
  function puppet(dt, x, y) {
    const { me } = w;
    const speed = Math.abs(me.vx);
    const go = clamp(speed / 400, 0, 1.3);
    let legL = 0;
    let legR = 0;
    let liftL = 0;
    let liftR = 0;
    let lean = 0;
    let bob = 0;
    let quick = 18; // how fast the pose follows
    if (me.carry) {
      const s = Math.sin(w.t * 9) * 10;
      legL = -38 + s; legR = -22 - s; lean = -6;
    } else if (w.mode === 'fly') {
      const s = Math.sin(w.t * 5) * 5;
      legL = 24 + s; legR = 40 - s; lean = 10 + clamp(me.vy * 0.03, -9, 9);
      quick = 8;
    } else if (me.climbing) {
      her.phase += dt * 13;
      const s = Math.sin(her.phase);
      legL = -22 * Math.max(0, s); legR = -22 * Math.max(0, -s); liftL = 26 * Math.max(0, s); liftR = 26 * Math.max(0, -s);
      lean = 3 + 3 * s;
    } else if (!me.ground) {
      const up = me.vy < 0;
      const s = Math.sin(w.t * 14) * 5;
      legL = up ? 30 : 16 + s; legR = up ? -36 : -26 - s; liftL = up ? 8 : 0; liftR = up ? 18 : 6; // a leap: one leg in front, one behind
      lean = go * (up ? 9 : 3);
      quick = 14;
    } else if (go > 0.08) {
      her.phase += (speed * dt * Math.PI * 2) / 178; // one full step of both legs takes 178 px
      const s = Math.sin(her.phase);
      const c = Math.cos(her.phase);
      const reach = 14 + 26 * Math.min(1, go);
      legL = -reach * s; legR = reach * s;
      liftL = 20 * go * Math.max(0, c); liftR = 20 * go * Math.max(0, -c);
      bob = -9 * go * Math.abs(c);
      lean = 8.5 * go + 2.5 * s * go;
      quick = 40;
    } else {
      her.phase = 0;
      bob = Math.sin(w.t * 2.6) * 1.2; // she breathes
    }
    const e = ease(quick, dt);
    her.legL += (legL - her.legL) * e;
    her.legR += (legR - her.legR) * e;
    her.liftL += (liftL - her.liftL) * e;
    her.liftR += (liftR - her.liftR) * e;
    her.lean += (lean - her.lean) * ease(16, dt);
    her.bob += (bob - her.bob) * ease(30, dt);
    her.look += (me.face - her.look) * ease(16, dt); // -1 left, 0 at us, 1 right: she turns by way of us, never as thin as paper
    // squash and stretch: a spring that is kicked when she jumps and lands
    her.sqv += (-(her.sq - 1) * 420 - her.sqv * 22) * dt;
    her.sq = clamp(her.sq + her.sqv * dt, 0.72, 1.24);
    const sq = reduced ? 1 + (her.sq - 1) * 0.35 : her.sq;
    const stretch = me.ground || me.carry ? 0 : clamp(Math.abs(me.vy) / 9000, 0, 0.07);
    const sy = sq + stretch;
    els.her.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    const { look } = her;
    els.squash.style.transform = `scale(${(1 / Math.sqrt(sy)).toFixed(4)}, ${sy.toFixed(4)})`;
    els.turn?.show(look);
    els.body.style.transform = `translateY(${her.bob.toFixed(2)}px) rotate(${(her.lean * look).toFixed(2)}deg)`;
    els.legL.style.transform = `translateY(${(her.bob * 0.4).toFixed(2)}px) rotate(${(her.legL * look).toFixed(2)}deg) translateY(${(-her.liftL).toFixed(2)}px)`;
    els.legR.style.transform = `translateY(${(her.bob * 0.4).toFixed(2)}px) rotate(${(her.legR * look).toFixed(2)}deg) translateY(${(-her.liftR).toFixed(2)}px)`;
    els.shadow.style.opacity = me.ground ? 1 : 0;
    els.cloudlet.style.opacity = me.carry ? 1 : 0;
    if (els.mount) els.mount.style.transform = `rotate(${clamp(me.vy * 0.035, -11, 11).toFixed(2)}deg)`;
    // a little dust behind her feet while she runs
    if (me.ground && go > 0.8 && w.t - dustAt > 0.26 && !reduced) {
      dustAt = w.t;
      dust(x - me.face * 26, y, 1);
    }
  }

  /** The pet runs the way she ran, a little later, jumps and all. */
  function follow(dt, x, y) {
    const { me } = w;
    const tip = path[path.length - 1];
    if (Math.abs(tip.x - x) + Math.abs(tip.y - y) > PATH_STEP) {
      path.push({ x, y, g: me.ground && !me.carry });
      if (path.length > 60) path.shift();
    } else if (me.ground) tip.g = true;
    let i = Math.max(0, path.length - 1 - Math.round(PET_BACK / PATH_STEP));
    const still = me.ground && Math.abs(me.vx) < 20;
    if (still) while (i < path.length - 1 && !path[i].g) i++; // it never waits in the air
    const to = path[i];
    const fly = w.mode === 'fly';
    const gx = fly ? x - 150 : still && i > path.length - 10 ? to.x - me.face * 60 : to.x;
    const gy = fly ? y - 30 + Math.sin(w.t * 3) * 14 : to.y;
    const dx = gx - pet.x;
    const e = ease(fly ? 5 : 16, dt);
    pet.x += dx * e;
    pet.y += (gy - pet.y) * e;
    if (Math.abs(dx) > 3 && !fly) pet.flip += (Math.sign(dx) - pet.flip) * ease(14, dt);
    else if (still || fly) pet.flip += (me.face - pet.flip) * ease(6, dt);
    const v = Math.abs(dx * e) / Math.max(dt, 0.001);
    pet.phase += v * dt * 0.05;
    const hop = v > 40 && to.g && !fly ? Math.abs(Math.sin(pet.phase)) * 13 : 0;
    pet.air += (hop - pet.air) * ease(30, dt);
    els.pet.style.transform = `translate3d(${pet.x}px, ${pet.y - pet.air}px, 0) scaleX(${mirrored(pet.flip).toFixed(3)})`;
  }

  return {
    cam,
    start() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } },
    stop() { cancelAnimationFrame(raf); raf = 0; },
    lift(y) { lifted = y; els.cam.classList.toggle('is-lifted', y !== null); },
    size(width) { cam.w = width; },
    jump() { cam.set = false; },
    dust, burst, tick,
  };
}

/** The setters of what moves by itself (World.jsx builds its actors with them). */
export const setters = {
  plat: (p, i, w) => (el, t) => {
    const [x, y] = platAt(p, t);
    el.style.transform = `translate3d(${x}px, ${y + (w.sunk[i] ?? 0)}px, 0)`;
  },
  swing: (p) => (el, t) => { el.style.transform = `translate3d(${p.x + p.w / 2}px, ${p.y - p.len}px, 0) rotate(${(-swingAngle(p, t) * 180) / Math.PI}deg)`; },
  part: (p) => (el) => { el.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`; },
};
