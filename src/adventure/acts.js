// The short shows: a thing she typed pops into the world and does its job, or comes by, is silly and leaves. Each act is a
// few element animations (transform, opacity) and ends where the page already stands, so nothing depends on it: a reload
// in the middle shows the finished thing.
//
//   act(id, word)     one motion for each need, and something extra for a few words; resolves when she may walk on
//   silly(word)       a wrong idea comes to say hello; sillyMoves() of them, by the word
//   fizzle()          a word nobody knows: a puff at her fingertips
//   solve(id)         a puzzle's door opens
import { play } from '../lib/sfx.js';
import { takeOff } from './world.js';
import { bulk, thingArt, windUrl } from './art.js';

const OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
const SQUISH = 'cubic-bezier(0.34, 1.36, 0.64, 1)';

export function createActs({ w, view, root, els, words, spotOf, reduced, faceFor }) {
  let live = true;
  const $ = (sel) => root.querySelector(sel);
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const go = (el, frames, duration, o = {}) => {
    if (!el || !live) return Promise.resolve();
    return el.animate(frames, { duration: reduced ? Math.min(duration, 500) : duration, easing: OUT, ...o }).finished.catch(() => {});
  };
  const move = (x, y, more = '') => `translate3d(${x}px, ${y}px, 0) ${more}`;

  /** It pops up: from nothing, too big for a moment, then itself. */
  function appear(id) {
    play('gift');
    const all = [...root.querySelectorAll(`[data-made="${id}"] .adv-made-in`)];
    return Promise.all(all.map((el, i) => go(el, [{ transform: 'scale(0) rotate(-12deg)', opacity: 0 }, { transform: 'scale(1.18, 0.92) rotate(3deg)', opacity: 1, offset: 0.55 }, { transform: 'scale(0.95, 1.06)', offset: 0.78 }, { transform: 'none' }], 620, { delay: i * 130, fill: 'backwards', easing: 'ease-out' })));
  }
  const thing = (id) => $(`[data-made="${id}"] .adv-made-in`);

  const EXTRA = {
    whale: (id) => { // it blows a fountain
      const j = w.level.jobs[id];
      for (let i = 0; i < 3; i++) setTimeout(() => live && (view.burst(j.x0 + 130, j.y - 120, 6, 'drop'), play('adv-splash')), i * 320);
      return pause(1000);
    },
    dragon: () => { // a hiccup, and a little smoke
      play('adv-puff');
      view.dust(w.me.x + 150, w.me.y - 60, 6);
      return pause(350);
    },
    sun: (id) => go(thing(id), [{ transform: 'none' }, { transform: 'translateY(260px) rotate(-120deg)', offset: 0.3 }, { transform: 'none' }], 1700, { easing: 'ease-in-out' }), // it sets and rises
    giraffe: (id) => go(thing(id), [{ transform: 'none' }, { transform: 'scale(1, 1.35)' }, { transform: 'none' }], 800, { easing: SQUISH }),
    pizza: (id) => go(thing(id), [{ transform: 'none' }, { transform: 'translateY(-210px) rotate(540deg)' }, { transform: 'rotate(1080deg)' }], 1100, { easing: 'ease-in-out' }), // tossed up high
    hammer: (id) => { play('adv-boing'); return go(thing(id), [{ transform: 'none' }, { transform: 'rotate(-40deg)' }, { transform: 'rotate(20deg)' }, { transform: 'none' }], 500); },
  };

  const JOB = {
    async cross(id, word) {
      const j = w.level.jobs[id];
      play('adv-splash');
      view.burst((j.x0 + j.x1) / 2 - 150, j.y + 20, 7, 'drop');
      await pause(250);
      faceFor('giggle', 1300);
    },
    async climb(id) {
      faceFor('wow', 900);
      await go(thing(id), [{ transform: 'translateY(10px)' }, { transform: 'translateY(-12px)' }, { transform: 'none' }], 420);
    },
    async eat(id) {
      const el = thing(id);
      const sleepy = $('[data-sleepy]');
      const happy = $('[data-happy]');
      await go(el, [{ transform: 'none' }, { transform: move(70, -150, 'rotate(20deg)') }, { transform: move(146, -58) }], 620, { fill: 'forwards', easing: 'ease-in-out' });
      for (const k of [0.78, 0.52, 0.2]) { // three big bites
        play('adv-chomp');
        view.burst(w.level.jobs[id].x + 76, w.level.jobs[id].y - 80, 3, 'crumb');
        go(sleepy, [{ transform: 'none' }, { transform: 'scale(1.04, 0.94)' }, { transform: 'none' }], 260);
        await go(el, [{ transform: move(146, -58, `scale(${k})`) }, { transform: move(146, -58, `scale(${k})`) }], 320, { fill: 'forwards' });
      }
      $('[data-bear]')?.classList.add('is-fed'); // he rolls out of the way, behind the path
      faceFor('giggle', 1600);
      play('adv-giggle');
      await go(happy, [{ transform: 'none' }, { transform: 'rotate(-5deg)' }, { transform: 'rotate(5deg)' }, { transform: 'none' }], 700);
      el.getAnimations().forEach((a) => a.cancel()); // what is left of it stays beside him
      await go(el, [{ transform: 'scale(0)' }, { transform: 'none' }], 260);
    },
    async light(id) {
      const dark = $('[data-dark]');
      await go(thing(id), [{ transform: 'none' }, { transform: move(-60, 70, 'scale(0.9)') }, { transform: 'none' }], 800, { easing: 'ease-in-out' });
      play('burst');
      view.burst(w.level.jobs[id].x + 40, w.level.jobs[id].y - 270, 10);
      faceFor('wow', 1500);
      await go(dark, [{ opacity: 1 }, { opacity: 0 }], 1100, { fill: 'forwards', easing: 'ease-in-out' });
    },
    async open(id) {
      const el = thing(id);
      const door = $('[data-gate="gate"] [data-door]');
      for (let i = 0; i < 3; i++) {
        await go(el, [{ transform: move(0, -70) }, { transform: move(112, -110, 'rotate(24deg)') }], 170, { fill: 'forwards', easing: 'ease-in' });
        play('adv-knock');
        go(door, [{ transform: 'none' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-4px)' }, { transform: 'none' }], 180);
        await go(el, [{ transform: move(112, -110, 'rotate(24deg)') }, { transform: move(0, -70) }], 190, { fill: 'forwards' });
      }
      await openDoor('gate');
      el.getAnimations().forEach((a) => a.cancel());
      await go(el, [{ transform: move(0, -70) }, { transform: 'none' }], 240, { easing: 'ease-in' });
    },
    async warm(id) {
      await toWind(id, [[170, -190], [236, -58]]);
      mood(id, 'happy');
      hearts(id);
      play('adv-giggle');
      await pause(900);
      await windLeaves(id);
    },
    async play(id) {
      const el = thing(id);
      mood(id, 'happy');
      for (const x of [230, 60, 250]) { // thrown back and forth
        play('adv-boing');
        await go(el, [{ transform: move(x === 60 ? 240 : 60, -120, 'rotate(0deg)') }, { transform: move(150, -330, 'rotate(200deg)') }, { transform: move(x, -130, 'rotate(400deg)') }], 640, { fill: 'forwards', easing: 'ease-in-out' });
        go($(`[data-wind="${id}"] .adv-wind-in`), [{ transform: 'none' }, { transform: 'scale(1.08, 0.92)' }, { transform: 'none' }], 260);
      }
      play('adv-giggle');
      hearts(id);
      await pause(500);
      el.getAnimations().forEach((a) => a.cancel());
      await windLeaves(id);
    },
    async sleep(id) {
      await go(thing(id), [{ transform: 'none' }, { transform: 'rotate(-5deg)' }, { transform: 'rotate(5deg)' }, { transform: 'none' }], 600);
      play('adv-yawn');
      await go($(`[data-wind="${id}"] .adv-wind-in`), [{ transform: 'none' }, { transform: 'scale(1.1, 1.08)' }, { transform: 'none' }], 1100, { easing: 'ease-in-out' }); // one last, huge yawn
      mood(id, 'asleep');
      $(`[data-wind="${id}"]`)?.classList.add('is-asleep');
      await go($(`[data-wind="${id}"]`), [{ transform: 'none' }, { transform: 'translateY(94px) scale(1.04, 0.94)' }, { transform: 'translateY(84px)' }], 1300, { fill: 'forwards', easing: 'ease-in-out' });
    },
    async fly() {
      play('adv-whoosh');
      await go(els.mount?.firstChild, [{ transform: 'scale(0) rotate(-20deg)' }, { transform: 'scale(1.2, 0.9)' }, { transform: 'none' }], 600);
      faceFor('wow', 1200);
      view.dust(w.me.x, w.me.y, 6);
      takeOff(w);
    },
  };

  async function toWind(id, [[x1, y1], [x2, y2]]) {
    play('adv-whoosh');
    const el = thing(id);
    await go(el, [{ transform: 'none' }, { transform: move(x1, y1, 'rotate(-14deg) scale(1.25)') }, { transform: move(x2, y2) }], 900, { fill: 'forwards', easing: 'ease-in-out' });
    setTimeout(() => el?.getAnimations().forEach((a) => a.cancel()), 1600); // it stays on the ground after
  }
  function mood(id, m) {
    const img = $(`[data-wind="${id}"] [data-face]`);
    if (img) img.src = windUrl(m);
    $(`[data-wind="${id}"]`)?.classList.add('is-calm');
  }
  const hearts = (id) => { const j = w.level.jobs[id]; view.burst(j.x + 90, j.y - 300, 8, 'heart'); };
  async function windLeaves(id) {
    play('adv-whoosh');
    const el = $(`[data-wind="${id}"]`);
    await go(el, [{ transform: 'none', opacity: 1 }, { transform: move(60, 24, 'scale(1.04, 0.94)'), opacity: 1, offset: 0.25 }, { transform: move(760, -420, 'scale(0.7)'), opacity: 0 }], 1300, { fill: 'forwards', easing: 'ease-in' });
    if (el) el.style.visibility = 'hidden';
  }
  async function openDoor(name) {
    play('adv-door');
    const gate = $(`[data-gate="${name}"]`);
    await go(gate?.querySelector('[data-door]'), [{ transform: 'none' }, { transform: 'translateY(-345px)' }], 900, { easing: 'ease-in-out' });
    gate?.classList.add('is-open');
  }

  /** The thing is on the page (World.jsx place()): it appears and does its job; then she is free to go. */
  async function act(id, word) {
    const { needs } = spotOf(id);
    await appear(id);
    if (!live) return;
    await EXTRA[word]?.(id);
    if (!live) return;
    await JOB[needs]?.(id, word);
    w.hold = false;
  }

  // ---- a wrong idea ------------------------------------------------------------------------------------------------------------
  const hop = (x, y) => `translate3d(${x}px, ${y}px, 0)`;
  const SILLY = [
    // it hops to her, bows and hops off
    () => [[0, 0], [70, -70], [130, 0], [130, 0, 'rotate(28deg)'], [130, 0], [60, -80], [-10, 0], [-120, -90], [-330, 0]],
    // it turns on its head and spins away
    () => [[110, 0], [110, -60, 'rotate(180deg)'], [110, -10, 'rotate(180deg)'], [110, -10, 'rotate(160deg)'], [110, -10, 'rotate(200deg)'], [110, -90, 'rotate(540deg) scale(1.1)'], [420, -420, 'rotate(1500deg) scale(0.2)']],
    // it grows and grows, and pops
    () => [[110, 0, 'scale(0.6)'], [110, 0, 'scale(1.1)'], [110, 0, 'scale(1)'], [110, 0, 'scale(1.5, 1.4)'], [110, 0, 'scale(1.4)'], [110, 0, 'scale(1.95, 1.8)'], [110, -30, 'scale(0)']],
    // a moonwalk
    () => [[40, 0], [90, -10, 'rotate(-8deg)'], [140, 0, 'rotate(8deg)'], [190, -10, 'rotate(-8deg)'], [120, 0, 'rotate(10deg)'], [40, -10, 'rotate(-10deg)'], [-60, 0, 'rotate(10deg)'], [-190, -10, 'rotate(-10deg)'], [-360, 0]],
  ];
  const codeOf = (word) => [...word].reduce((n, ch) => n + ch.charCodeAt(0), 0);

  async function silly(word) {
    const box = $('[data-visit]');
    const art = thingArt(word, words[word]);
    const size = 132 * bulk(word);
    const el = document.createElement(art.src ? 'img' : 'span');
    el.className = art.src ? 'adv-pic adv-visitor' : 'adv-emoji adv-visitor';
    if (art.src) {
      el.src = art.src;
      el.alt = '';
      el.style.width = `${art.h > art.w * 1.5 ? size * 0.6 : size}px`;
    } else {
      el.textContent = art.pic;
      el.style.fontSize = `${Math.round(size * 0.84)}px`;
    }
    const many = word === 'duck' ? 4 : 1; // ducks never come alone
    const all = Array.from({ length: many }, (_, i) => (i ? el.cloneNode(true) : el));
    const x = w.me.x + 60;
    const flying = w.mode === 'fly';
    all.forEach((e, i) => {
      e.style.left = `${x - i * 84}px`;
      e.style.top = `${w.me.y + (flying ? 10 : 0)}px`;
      if (i) e.style.scale = '0.62';
      box.append(e);
    });
    play('pop');
    faceFor('wow', 700);
    view.dust(x + 80, w.me.y - 20, 4);
    const frames = SILLY[codeOf(word) % SILLY.length]().map(([a, b, more = '']) => ({ transform: `translate(-50%, -100%) ${hop(a, b)} ${more}` }));
    await Promise.all(all.map((e, i) => go(e, [{ ...frames[0], opacity: 0 }, ...frames.slice(1, -1).map((f) => ({ ...f, opacity: 1 })), { ...frames.at(-1), opacity: 0 }], 2300, { delay: i * 150, fill: 'both', easing: 'linear' })));
    faceFor('giggle', 1200);
    all.forEach((e) => e.remove());
  }

  async function solve(id) {
    if (id === 'c-code') await openDoor('crystaldoor');
    else {
      play('burst');
      view.burst(w.me.x + 110, w.me.y - 170, 8);
      faceFor('giggle', 1400);
      await pause(500);
    }
    w.hold = false;
  }

  function fizzle() {
    play('adv-puff');
    faceFor('oops', 900);
    view.dust(w.me.x + 74, w.me.y - 120, 5);
  }

  return { act, silly, solve, fizzle, stop() { live = false; } };
}
