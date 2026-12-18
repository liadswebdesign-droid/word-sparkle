import { describe, expect, it } from 'vitest';
import { FLY_BOTTOM, FLY_TOP, TUNE, createWorld, openSpot, step, takeOff } from './world.js';

const FRAME = 1000 / 60;
const flat = (more = {}) => ({ start: 200, back: 60, exit: 9000, ground: [[0, 10000, 600]], ...more });
const pad = () => ({ left: false, right: false, jump: false, presses: 0 });
const press = (i) => { i.jump = true; i.presses++; };
/** Steps ms of play; each(w, t) after every frame. Returns the events. */
function run(w, i, ms, each) {
  const seen = [];
  for (let t = 0; t < ms; t += FRAME) {
    step(w, i, FRAME);
    seen.push(...w.events.splice(0));
    each?.(w, t);
  }
  return seen;
}
/** How high one jump goes when the button is held for `hold` ms. */
function height(hold, tune) {
  const w = createWorld(flat(), { tune });
  const i = pad();
  let top = 600;
  press(i);
  run(w, i, 1400, (_, t) => { if (t >= hold) i.jump = false; top = Math.min(top, w.me.y); });
  expect(w.me.y).toBe(600);
  return 600 - top;
}

describe('jumping', () => {
  it('the longer she holds, the higher: a tap about 75 px, held about 210', () => {
    const at = [0, 80, 160, 400].map((ms) => height(ms));
    expect(at[0]).toBeGreaterThan(60);
    expect(at[0]).toBeLessThan(95);
    for (let k = 1; k < at.length; k++) expect(at[k]).toBeGreaterThan(at[k - 1] + 20);
    expect(at[3]).toBeGreaterThan(195);
    expect(at[3]).toBeLessThan(225);
  });
  it('is the same at 30, 60 and 120 pictures a second', () => {
    const tops = [1000 / 30, FRAME, 1000 / 120].map((ms) => {
      const w = createWorld(flat());
      const i = pad();
      press(i);
      let top = 600;
      for (let t = 0; t < 1200; t += ms) { step(w, i, ms); top = Math.min(top, w.me.y); }
      return 600 - top;
    });
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(6);
  });
  it('a press shorter than a frame still jumps', () => {
    const w = createWorld(flat());
    const i = pad();
    i.presses++;
    expect(run(w, i, 60).some((e) => e.type === 'jump')).toBe(true);
  });
  it('the presses of the scene before do not make her hop as she comes in', () => {
    const jumps = (o) => run(createWorld(flat(), o), { ...pad(), presses: 5 }, 400).filter((e) => e.type === 'jump').length;
    expect(jumps({ presses: 5 })).toBe(0);
    expect(jumps({})).toBe(1); // what happened without it
  });
  it('one press is one jump, also when she holds on', () => {
    const w = createWorld(flat());
    const i = pad();
    press(i);
    expect(run(w, i, 3000).filter((e) => e.type === 'jump')).toHaveLength(1);
  });

  // a ledge at x 1000; she runs off it and presses `late` ms after her last step on it
  const offTheLedge = (late, tune = TUNE) => {
    const w = createWorld(flat({ ground: [[0, 1000, 600], [2000, 4000, 600]] }), { at: 700, tune });
    const i = pad();
    i.right = true;
    let off = null;
    const seen = run(w, i, 1000, (_, t) => {
      if (off === null && !w.me.ground) off = t;
      if (off !== null && !i.jump && t - off >= late) press(i);
    });
    return seen.some((e) => e.type === 'jump');
  };
  it('a moment of grace: a jump just after the ledge counts, a late one does not', () => {
    expect(offTheLedge(60)).toBe(true);
    expect(offTheLedge(250)).toBe(false);
    expect(offTheLedge(60, { ...TUNE, coyote: 0 })).toBe(false); // without the rule it would not
  });
  // she falls from a jump and presses again `early` ms before she lands
  const again = (early, tune = TUNE) => {
    const land = (() => {
      const w = createWorld(flat(), { tune });
      const i = pad();
      press(i);
      let t0 = 0;
      run(w, i, 1500, (_, t) => { if (t > 100 && !t0 && w.me.ground) t0 = t; });
      return t0;
    })();
    const w = createWorld(flat(), { tune });
    const i = pad();
    press(i);
    let second = false;
    return run(w, i, 1500, (_, t) => {
      if (t > 450 && !second) i.jump = false;
      if (!second && t >= land - early) { second = true; press(i); }
    }).filter((e) => e.type === 'jump').length;
  };
  it('a jump pressed just before she lands still counts', () => {
    expect(again(80)).toBe(2);
    expect(again(300)).toBe(1);
    expect(again(80, { ...TUNE, buffer: 0.01 })).toBe(1);
  });
});

describe('running', () => {
  it('is at full speed within a fifth of a second, and stops as fast', () => {
    const w = createWorld(flat());
    const i = pad();
    i.right = true;
    run(w, i, 200);
    expect(w.me.vx).toBe(TUNE.run);
    i.right = false;
    const x = w.me.x;
    run(w, i, 200);
    expect(w.me.vx).toBe(0);
    expect(w.me.x - x).toBeLessThan(40);
  });
  it('after a sleep of the tab she has not run away', () => {
    const w = createWorld(flat());
    const i = { ...pad(), right: true };
    step(w, i, 60000);
    expect(w.me.x).toBeLessThan(300);
  });
  it('cannot go behind the start of the first scene; in a later one she walks back into the last', () => {
    for (const before of [false, true]) {
      const w = createWorld(flat(), { before });
      const seen = run(w, { ...pad(), left: true }, 2000);
      expect(seen.some((e) => e.type === 'back')).toBe(before);
      expect(w.me.x).toBeGreaterThanOrEqual(60);
    }
  });
});

describe('a fall', () => {
  it('a small cloud carries her back to the ground she stood on; nothing is lost', () => {
    const w = createWorld(flat({ ground: [[0, 1000, 600], [3000, 4000, 600]], stars: [[900, 520]] }), { at: 700 });
    const i = { ...pad(), right: true };
    const seen = run(w, i, 1500);
    expect(seen.map((e) => e.type)).toContain('fall');
    i.right = false;
    const more = run(w, i, 2500);
    expect(more.map((e) => e.type)).toContain('back-on-ground');
    expect(w.me.ground).toBe(true);
    expect(w.me.x).toBeGreaterThan(850);
    expect(w.me.x).toBeLessThan(1000);
    expect(w.taken.size).toBe(1);
  });
});

describe('a spot', () => {
  const spots = [{ id: 'a', x: 1200 }];
  it('stops her softly and rests her buttons until it is open', () => {
    const w = createWorld(flat(), { spots });
    const i = { ...pad(), right: true };
    let worst = 0;
    let v = 0;
    const seen = run(w, i, 5000, () => { worst = Math.max(worst, v - w.me.vx); v = w.me.vx; });
    expect(seen.filter((e) => e.type === 'spot')).toHaveLength(1);
    expect(worst).toBeLessThan(90); // no sudden stop: at most this much less in one frame
    press(i);
    run(w, i, 500);
    expect(w.me.x).toBeLessThanOrEqual(1200);
    expect(w.me.y).toBe(600);
    openSpot(w, 'a');
    run(w, i, 1000);
    expect(w.me.x).toBeGreaterThan(1300);
  });
  it('a jump over it does not get her past it', () => {
    const w = createWorld(flat(), { spots, at: 1050 });
    const i = { ...pad(), right: true };
    press(i);
    run(w, i, 2000);
    expect(w.me.x).toBeLessThanOrEqual(1200);
    expect(w.hold).toBe(true);
  });
});

describe('a boat and a lift', () => {
  const river = flat({ ground: [[0, 1000, 600], [1640, 4000, 600]], jobs: { r: { x0: 1000, x1: 1640, y: 600 } } });
  const sail = (word, play) => {
    const w = createWorld(river, { spots: [{ id: 'r', x: 900 }], done: ['r'], made: { r: { w: word, needs: 'cross' } }, at: 900 });
    return { w, seen: run(w, pad(), 7000, play) };
  };
  it('a girl who only holds on to "right" gets over the river: she stands at the bow until it lands', () => {
    const w = createWorld(river, { spots: [{ id: 'r', x: 900 }], done: ['r'], made: { r: { w: 'boat', needs: 'cross' } }, at: 900 });
    const seen = run(w, { ...pad(), right: true }, 5000);
    expect(seen.filter((e) => e.type === 'fall')).toEqual([]);
    expect(w.me.x).toBeGreaterThan(1700);
  });
  it('she rides, then walks off onto the bank without a jump', () => {
    const { w, seen } = sail('raft', null);
    expect(seen.length).toBe(0);
    const i = { ...pad(), right: true };
    const at = run(w, i, 5000, () => { i.right = w.me.x < 1050 || w.things.r.parts[0].x > 1500; });
    expect(at.filter((e) => e.type === 'fall')).toEqual([]);
    expect(w.me.on).toBe('g');
    expect(w.me.x).toBeGreaterThan(1650);
  });
  it('she can still jump into the water', () => {
    const w = createWorld(river, { spots: [{ id: 'r', x: 900 }], done: ['r'], made: { r: { w: 'boat', needs: 'cross' } }, at: 900 });
    const i = { ...pad(), right: true };
    const seen = run(w, i, 2500, () => { if (w.me.on?.kind === 'ferry' && !i.jump) press(i); });
    expect(seen.some((e) => e.type === 'fall')).toBe(true);
  });
  it('on the way over she stands on the picture of the boat, not on its last pixel', () => {
    const w = createWorld(river, { spots: [{ id: 'r', x: 900 }], done: ['r'], made: { r: { w: 'boat', needs: 'cross' } }, at: 900 });
    let left = Infinity; // of the deck before her
    run(w, { ...pad(), right: true }, 9000, () => { const b = w.me.on; if (b?.kind === 'ferry' && b.to - b.x > 4) left = Math.min(left, b.x + b.w / 2 - w.me.x); });
    expect(left).toBeGreaterThan(40);
    expect(left).toBeLessThan(60);
    expect(w.me.x).toBeGreaterThan(1700);
  });
  it('she walks up the steps she made, hop by hop, without the jump button', () => {
    const wall = flat({ ground: [[0, 1000, 620], [1000, 4000, 190]], jobs: { c: { x: 1000, y: 620, top: 190 } } });
    for (const word of ['stairs', 'box', 'hill']) {
      const w = createWorld(wall, { spots: [{ id: 'c', x: 530 }], done: ['c'], made: { c: { w: word, needs: 'climb' } }, at: 530 });
      run(w, { ...pad(), right: true }, 6000);
      expect(w.me.x, word).toBeGreaterThan(1100);
      expect(w.me.y).toBe(190);
    }
  });
  it('a lift goes up with her, also when she hops on it all the time', () => {
    const wall = flat({ ground: [[0, 1000, 620], [1000, 4000, 190]], jobs: { c: { x: 1000, y: 620, top: 190 } } });
    const w = createWorld(wall, { spots: [{ id: 'c', x: 700 }], done: ['c'], made: { c: { w: 'balloon', needs: 'climb' } }, at: 700 });
    const i = { ...pad(), right: true };
    run(w, i, 12000, () => { i.jump = false; if (w.me.ground) press(i); });
    expect(w.me.x).toBeGreaterThan(1100);
  });
});

describe('flying', () => {
  const sky = () => flat({ clouds: [[1500, 420, 60, 'storm']] });
  it('rises while she holds, sinks when she lets go, always forward, never off the screen', () => {
    const w = createWorld(sky(), { at: 2000, flying: true });
    const i = pad();
    let x = w.me.x;
    press(i);
    run(w, i, 3000, () => { expect(w.me.x).toBeGreaterThan(x); x = w.me.x; expect(w.me.y).toBeGreaterThanOrEqual(FLY_TOP); });
    expect(w.me.y).toBeLessThan(FLY_TOP + 40);
    i.jump = false;
    run(w, i, 3000, () => expect(w.me.y).toBeLessThanOrEqual(FLY_BOTTOM));
    expect(w.me.y).toBeGreaterThan(FLY_BOTTOM - 40);
  });
  it('a storm cloud throws her softly and lets her go on', () => {
    const w = createWorld(sky(), { at: 900, flying: true });
    const i = pad();
    const seen = run(w, i, 12000, () => { if (w.me.y > 470 !== i.jump) { if (i.jump) i.jump = false; else press(i); } });
    expect(seen.some((e) => e.type === 'puff')).toBe(true);
    expect(w.me.x).toBeGreaterThan(1700);
  });
  it('she takes off from the ground', () => {
    const w = createWorld(flat());
    takeOff(w);
    run(w, pad(), 300);
    expect(w.mode).toBe('fly');
    expect(w.me.y).toBeLessThan(600);
  });
});
