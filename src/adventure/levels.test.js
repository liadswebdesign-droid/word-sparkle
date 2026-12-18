import { describe, expect, it } from 'vitest';
import { FIXTURE } from './fixture.js';
import { shapeChapter } from './data.js';
import { findWay, play, settle } from './robot.js';
import { WAYS } from './things.js';
import { TUNE, createWorld, openSpot, platAt, step, takeOff } from './world.js';

const chapter = shapeChapter(FIXTURE.chapters[0]);
const sceneOf = (id) => chapter.scenes.find((s) => s.id === id);
// 20% to spare: jumps 20% lower, and (with the shorter time in the air) 20% shorter
const WEAK = { ...TUNE, jump: TUNE.jump * Math.sqrt(0.8), bounce: TUNE.bounce * Math.sqrt(0.8), run: TUNE.run * 0.9 };
const FIRST = { cross: 'bridge', climb: 'ladder' };

const worldOf = (scene, o = {}) => createWorld(scene.level, { spots: scene.spots, ...o });
const solve = (w, scene, id, word) => {
  const s = scene.spots.find((x) => x.id === id);
  openSpot(w, id, s.needs && s.needs !== 'fly' ? { w: word ?? FIRST[s.needs] ?? 'x', needs: s.needs } : undefined);
  w.hold = false;
  if (s.needs === 'fly') takeOff(w);
};
const atSpot = (id) => (w, e) => e?.type === 'spot' && e.id === id;
const atExit = (w, e) => e?.type === 'exit';

/** Plays a scene from its start to its end; way(id) = the word at a spot. Returns the time it took, or where it got stuck. */
function walk(scene, o = {}, way) {
  let w = worldOf(scene, o);
  let ms = 0;
  for (const s of scene.spots) {
    const r = findWay(w, atSpot(s.id));
    if (!r) return `no way to ${s.id}`;
    ({ w } = r);
    ms += r.ms;
    solve(w, scene, s.id, way?.(s));
  }
  if (scene.id === 'castle') return ms; // it ends at its last spot
  const r = findWay(w, atExit);
  return r ? ms + r.ms : 'no way to the exit';
}

describe('the robot plays the levels', () => {
  for (const scene of chapter.scenes) {
    it(`${scene.id}: every gap and ledge on the way has 20% to spare`, () => {
      expect(walk(scene, { tune: WEAK })).toBeTypeOf('number');
    }, 60000);
  }

  it('a gap that is too wide stops the robot (so the tests above do see a bad level)', () => {
    const scene = sceneOf('woods');
    const ground = scene.level.ground.map((g) => [...g]);
    ground[1][1] -= 230; // the first gap: 150 -> 380
    expect(walk({ ...scene, level: { ...scene.level, ground } }, { tune: WEAK })).toBe('no way to w-river');
  }, 60000);

  it('every way of crossing the river and of climbing the wall works', () => {
    const tried = { cross: 0, climb: 0 };
    for (const [sceneId, spot, needs] of [['woods', 'w-river', 'cross'], ['cave', 'c-wall', 'climb']]) {
      const scene = sceneOf(sceneId);
      const x = scene.spots.find((s) => s.id === spot).x;
      const past = (scene.level.jobs[spot].x1 ?? scene.level.jobs[spot].x) + 60;
      for (const word of [...Object.values(WAYS[needs]).map((l) => l?.[0]), 'whale']) {
        if (!word) continue;
        const upTo = scene.spots.slice(0, scene.spots.findIndex((s) => s.id === spot)).map((s) => s.id);
        const w = worldOf(scene, { at: x, done: upTo, tune: WEAK });
        solve(w, scene, spot, word);
        expect(findWay(w, (v) => v.me.ground && v.me.on === 'g' && v.me.x > past, { towards: (v) => v.me.x - v.me.y }), `${word} (${needs})`).not.toBeNull();
        tried[needs]++;
      }
    }
    expect(tried).toEqual({ cross: 4, climb: 4 });
  }, 60000);

  it('every higher way can be reached too, with the same 20%', () => {
    for (const scene of chapter.scenes) {
      const at = (x) => createWorld(scene.level, { tune: WEAK, at: x });
      const plats = at().plats.map((p, i) => ({ ...p, i })).sort((a, b) => a.x - b.x);
      const before = []; // she may come from the ground, from a mushroom, or from the ledge before
      for (const p of plats) {
        const near = scene.level.bounce.filter(([x]) => x < p.x + 100 && x > p.x - 900).map(([x]) => x - 120);
        const edge = Math.max(scene.level.start, ...scene.level.ground.filter(([a]) => a < p.x - 100).map(([, b]) => Math.min(p.x - 150, b - 60)));
        const towards = (w) => -Math.abs(w.me.x - (p.x + p.w / 2)) - 2 * Math.max(0, w.me.y - p.y);
        let found = null;
        for (const from of [...before.slice(-2).reverse(), ...near.reverse().map(at), at(edge)]) {
          found = findWay(from, (w) => w.me.ground && w.me.on === p.i, { tries: 40000, towards });
          if (found) break;
        }
        expect(found, `${scene.id}: the ledge at ${p.x}, ${p.y}`).not.toBeNull();
        before.push(found.w);
      }
    }
  }, 120000);

  it('wherever she hops about and however often she falls, there is a way on', () => {
    let seed = 7;
    const dice = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
    let falls = 0;
    for (const scene of chapter.scenes.filter((s) => s.mode === 'run')) {
      let w = worldOf(scene);
      for (const s of scene.spots) {
        for (let round = 0; round < 60 && w.me.x < s.x - 200; round++) {
          const input = { left: false, right: false, jump: false, presses: w.me.pressed };
          for (let k = 0; k < 12; k++) { // she plays about: mostly to the right, jumps when she likes
            const e = play(w, { dir: dice(4) ? 1 : -1, hold: [0, 0, 90, 260][dice(4)], ms: 120 + dice(400) }, input);
            if (e?.type === 'fall') falls++;
            if (w.hold) break;
          }
          settle(w, input);
          expect(w.me.ground).toBe(true);
          if (w.hold) break;
        }
        const r = w.hold ? { w } : findWay(w, atSpot(s.id));
        expect(r, `${scene.id}: no way to ${s.id} from x ${Math.round(w.me.x)}`).not.toBeNull();
        ({ w } = r);
        solve(w, scene, s.id);
      }
    }
    expect(falls).toBeGreaterThan(20); // it did miss jumps
  }, 120000);

  it('the cushion over the last drum of the castle does not drop her into the gap behind it', () => {
    const scene = sceneOf('castle');
    for (const jump of [false, true]) { // she holds on to "right" from the drum on, and jumps off the cushion or not
      const w = createWorld(scene.level, { spots: scene.spots, done: scene.spots.map((s) => s.id), at: 19950 });
      const input = { left: false, right: true, jump: false, presses: 0 };
      const i = w.plats.findIndex((p) => p.x === 20610);
      let onIt = false;
      let fell = false;
      for (let t = 0; t < 5000 && w.me.x < 21200; t += 1000 / 60) {
        step(w, input, 1000 / 60);
        onIt ||= w.me.on === i;
        if (jump && w.me.on === i && w.me.x > 20760 && !input.jump) { input.jump = true; input.presses++; }
        fell ||= w.events.splice(0).some((e) => e.type === 'fall');
      }
      expect([onIt, fell]).toEqual([true, false]);
    }
  });

  it('what hangs alone over a gap, every swing and the crystal of the cave, is never too far to jump to, or off', () => {
    for (const scene of chapter.scenes) {
      const { ground, plats } = createWorld(scene.level, { spots: [] });
      for (const p of plats.filter((q) => q.swings || (scene.id === 'cave' && q === plats.find((r) => r.moves)))) {
        const from = Math.max(...ground.map(([, b]) => b).filter((b) => b < p.x + p.w / 2));
        const to = Math.min(...ground.map(([a]) => a).filter((a) => a > p.x + p.w / 2));
        for (let t = 0; t < 8; t += 0.05) {
          const [x] = platAt(p, t);
          expect(Math.max(x - from, to - x - p.w), `${scene.id} ${p.x}`).toBeLessThan(310);
        }
      }
    }
  });

  it('she can walk back to the start of a scene', () => {
    for (const scene of chapter.scenes.filter((s) => s.mode === 'run')) {
      const all = scene.spots.map((s) => s.id);
      const made = Object.fromEntries(scene.spots.filter((s) => FIRST[s.needs]).map((s) => [s.id, { w: FIRST[s.needs], needs: s.needs }]));
      const w = worldOf(scene, { done: all, made, at: scene.spots.at(-1).x, before: true });
      expect(findWay(w, (v, e) => e?.type === 'back', { towards: (v) => -v.me.x, tries: 200000 }), scene.id).not.toBeNull();
    }
  }, 120000);

  it('no ledge ever moves into the ground', () => {
    for (const scene of chapter.scenes) {
      const w = worldOf(scene);
      for (const p of w.plats) {
        for (let t = 0; t < 6; t += 0.1) {
          const [x, y] = platAt(p, t);
          for (const [a, b, g] of w.ground) expect(x + p.w < a || x > b || y < g - 44, `${scene.id}: ${p.x}, ${p.y}`).toBe(true);
        }
      }
    }
  });
});
