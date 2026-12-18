// One scene of the adventure on the page: the sky, the ground, everything on it, her and her pet. The elements are made
// once; view.js moves them. What she typed joins them (`made`), and stays.
//
//   <World scene={scene} done={[...]} made={{ spot: word }} start={x} face flying before words recipe input api={ref} onEvent reduced />
//   api.current = { w (world.js), view, place(spotId, word), act(spotId, word), silly(word), solve(spotId) }   (acts.js)
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { createWorld, openSpot } from './world.js';
import { createView, setters } from './view.js';
import { createActs } from './acts.js';
import { HER_H, PETS_H, Puppet } from './Puppet.jsx';
import { SCENE_LOOK, artUrl, bulk, farUrl, fillUrl, looksLeft, nearUrl, petUrl, pieceUrl, platUrl, thingArt, topPainted, topUrl, windUrl } from './art.js';

export const WORLD_H = 800;
const DEPTH = 760; // how far the ground goes down: the camera looks under it when the letter keys are open
const WIND_MOOD = { 'k-cold': 'cold', 'k-bored': 'bored', 'k-tired': 'tired' };
const NAP = 84; // how far it sinks when it falls asleep (acts.js)
const DOOR_OF = { gate: 'k-gate', crystaldoor: 'c-code' };
const WORN = ['wing', 'wings', 'cape', 'jetpack']; // she flies with these on her back, not on top of them
const LOGS = ['log', 'logs', 'tree', 'trunk', 'branch', 'wood', 'stick', 'pole'];

const at = (x, y) => ({ transform: `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)` });
/** A picture in a box: the drawn one, or the emoji. (x, y) = the middle of its bottom. */
/** ride: she is carried by it, to the right. */
export function Pic({ art, size, class: cls = '', ride }) {
  if (!art.src) return <span class={`adv-emoji ${cls}`} style={{ fontSize: `${Math.round(size * 0.84)}px`, width: `${size}px`, height: `${size}px`, scale: ride && looksLeft(art) ? '-1 1' : undefined }}>{art.pic}</span>;
  return <img class={`adv-pic ${cls}`} src={art.src} alt="" width={size} height={Math.round((size * art.h) / art.w)} draggable={false} />;
}

/** One part of a thing she made: its picture hangs on the part's (x, y), her feet's line at `seat` of its height. */
function Part({ p, word, entry }) {
  if (p.kind === 'span' && p.w > 200) {
    const art = thingArt(word, entry, { w: p.w });
    const own = art.src && art.w === Math.round(p.w);
    const h = own ? art.h : 52;
    return <img class="adv-pic adv-part" src={own ? art.src : platUrl(LOGS.includes(word) ? 'log' : 'wood', Math.round(p.w))} alt="" width={Math.round(p.w)} height={h} style={{ left: `${-p.w / 2}px`, top: `${-(own ? art.seat * h : 3)}px` }} draggable={false} />;
  }
  if (p.kind === 'rope') {
    const h = p.base - p.top + 60;
    let art = thingArt(word, entry, { h });
    if (!art.src || art.h !== Math.round(h)) art = thingArt('rope', null, { h });
    return <img class="adv-pic adv-part" src={art.src} alt="" width={art.w} height={h} style={{ left: `${-art.w / 2}px`, top: '-50px' }} draggable={false} />;
  }
  if (p.kind === 'step' && ['stairs', 'stair', 'staircase', 'escalator', 'steps', 'step'].includes(word)) {
    return <img class="adv-pic adv-part" src={platUrl('brick', p.w)} alt="" width={p.w} height="52" style={{ left: `${-p.w / 2}px`, top: '-3px' }} draggable={false} />;
  }
  const art = p.kind === 'spring' && word === 'trampoline' ? { src: pieceUrl('drum'), w: 150, h: 110, seat: 0.3 } : thingArt(word, entry, p.kind === 'spring' && word === 'spring' ? { w: p.w } : {});
  const w = p.kind === 'ferry' ? p.w * 1.28 : p.kind === 'lift' ? 220 : p.w * 1.1;
  const h = art.src ? (w * art.h) / art.w : w;
  const seat = art.seat ?? (p.kind === 'ferry' ? 0.45 : p.kind === 'lift' ? 0.4 : 0.14);
  return <span class="adv-part" style={{ left: `${-w / 2}px`, top: `${-seat * h}px` }}><Pic art={art} size={w} ride={p.kind === 'ferry'} /></span>;
}

export function World({ scene, done, made, start, face: look0 = 1, flying, before, words, recipe, input, api, onEvent, reduced }) {
  const { level } = scene;
  const [things, setThings] = useState(() => Object.fromEntries(Object.entries(made).filter(([id]) => scene.spots.some((s) => s.id === id))));
  const [face, setFace] = useState('happy');
  const [size, setSize] = useState(() => [window.innerWidth, window.innerHeight]);
  const w = useMemo(() => {
    const needsOf = (id) => scene.spots.find((s) => s.id === id)?.needs;
    const made0 = createWorld(level, {
      presses: input.presses, // the jumps of the last scene are not pressed again here
      spots: scene.spots, done, at: start, flying, before,
      made: Object.fromEntries(Object.entries(things).map(([id, word]) => [id, { w: word, needs: needsOf(id) }])),
    });
    made0.me.face = look0;
    return made0;
  }, []);
  const els = useRef({ actors: [], stars: [], bounce: [], clouds: [], puffs: [], bits: [], plats: [], parts: {} }).current;
  const root = useRef(null);
  const view = useRef(null);
  const set = useMemo(() => {
    const one = {};
    return (name) => (one[name] ??= (el) => { els[name] = el; });
  }, []);
  const list = (name, i) => (el) => { if (el) els[name][i] = el; };
  const spotOf = (id) => scene.spots.find((s) => s.id === id);

  const scale = size[1] / WORLD_H;
  const width = size[0] / scale;
  useLayoutEffect(() => {
    const read = () => setSize([window.innerWidth, window.innerHeight]);
    window.addEventListener('resize', read);
    return () => window.removeEventListener('resize', read);
  }, []);

  // what moves by itself, and the things that come later
  const actors = () => {
    const a = [];
    w.plats.forEach((p, i) => {
      const reach = Math.abs(p.dx ?? 0) + (p.swings ? p.len : 0);
      a.push({ el: els.plats[i], x: p.x - reach, w: p.w + reach * 2, set: p.moves || p.sinks ? setters.plat(p, i, w) : p.swings ? setters.swing(p) : null });
    });
    level.stars?.forEach(([x], i) => a.push({ el: els.stars[i], x: x - 28, w: 56 }));
    level.clouds?.forEach(([x], i) => a.push({ el: els.clouds[i]?.parentNode, x: x - 120, w: 240 }));
    for (const [id, t] of Object.entries(w.things)) t.parts.forEach((p, i) => {
      const el = els.parts[`${id}:${i}`];
      if (el) a.push({ el, x: -1e6, w: 2e6, set: p.kind === 'ferry' || p.kind === 'lift' ? setters.part(p) : null });
    });
    return a.filter((x) => x.el);
  };

  useLayoutEffect(() => {
    els.actors.push(...actors());
    const v = createView({ world: w, els, input, tiles: { far: SCENE_LOOK[scene.id].far, near: SCENE_LOOK[scene.id].near }, reduced, onEvent: (e) => latest.current(e) });
    view.current = v;
    v.size(width);
    const act = createActs({ w, view: v, root: root.current, els, words, spotOf, reduced, faceFor });
    api.current = {
      w, view: v, ...act,
      /** Puts the thing in the world (not free to use yet) and waits until it is on the page. */
      place: (id, word) => new Promise((r) => {
        placed.current = r;
        openSpot(w, id, spotOf(id).needs === 'fly' ? undefined : { w: word, needs: spotOf(id).needs });
        w.hold = true;
        setThings((t) => ({ ...t, [id]: word }));
      }),
    };
    v.start();
    return () => { v.stop(); act.stop(); clearTimeout(faceTimer.current); api.current = null; };
  }, []);
  const placed = useRef(null);
  useLayoutEffect(() => {
    if (!view.current) return;
    els.actors.length = 0;
    els.actors.push(...actors());
    placed.current?.();
    placed.current = null;
  }, [things]);
  useLayoutEffect(() => { view.current?.size(width); }, [width]);

  // her face: one swap at an event, back to happy after a moment
  const faceTimer = useRef(0);
  function faceFor(f, ms = 900) {
    setFace(f);
    clearTimeout(faceTimer.current);
    if (f !== 'happy') faceTimer.current = setTimeout(() => setFace('happy'), ms);
  }
  const latest = useRef(null);
  latest.current = (e) => {
    if (e.type === 'fall') faceFor('wow', 1000);
    else if (e.type === 'back-on-ground') faceFor('giggle', 1100);
    else if (e.type === 'bounce' || e.type === 'puff') faceFor('giggle', 900);
    onEvent?.(e);
  };

  const flyWord = things['s-fly'] ?? (flying ? made['s-fly'] : null);
  const puppet = useMemo(() => {
    const art = flyWord ? thingArt(flyWord, words[flyWord]) : null;
    const mw = 230;
    const mh = art?.src ? (mw * art.h) / art.w : mw;
    return (
      <Puppet recipe={recipe} expr={face} set={set} cloudlet={pieceUrl('cloudlet')}
        mount={art && <span class="adv-mount-pic" style={{ left: `${-mw / 2}px`, top: `${WORN.includes(flyWord) ? -mh / 2 - 84 : -(art.seat ?? 0.42) * mh}px` }}><Pic art={art} size={mw} ride /></span>} />
    );
  }, [recipe, face, flyWord]);

  const look = SCENE_LOOK[scene.id];
  const ground = useMemo(() => <Ground scene={scene} els={els} list={list} done={done} />, []);
  const was = useMemo(() => new Set(done), []); // finished before she came: a spot she solves now is the acts' to show
  const tile = (n) => Math.ceil((width + n) / n) * n;

  return (
    <div ref={root} class={`adv-world is-${scene.id}`} style={{ background: look.sky }}>
      <div class="adv-scale" style={{ width: `${width}px`, height: `${WORLD_H}px`, transform: `scale(${scale})` }}>
        <div ref={set('far')} class="adv-far" style={{ width: `${tile(look.far)}px`, backgroundImage: `url("${farUrl(scene.id)}")`, backgroundSize: `${look.far}px 800px` }} />
        <div ref={set('near')} class="adv-near" style={{ width: `${tile(look.near)}px`, backgroundImage: `url("${nearUrl(scene.id)}")`, backgroundSize: `${look.near}px 800px` }} />
        <div class="adv-mist" />
        <div ref={set('cam')} class="adv-cam">
          {scene.spots.map((s) => WIND_MOOD[s.id] && (!was.has(s.id) || s.id === 'k-tired') && <Wind key={s.id} id={s.id} job={level.jobs[s.id]} mood={was.has(s.id) ? 'asleep' : WIND_MOOD[s.id]} />)}
          {ground}
          {Object.entries(things).map(([id, word]) => <Made key={id} id={id} word={word} entry={words[word]} thing={w.things[id]} job={level.jobs?.[id]} needs={spotOf(id)?.needs} els={els} />)}
          <div class="adv-visit" data-visit />
          <img ref={set('pet')} class="adv-pet" src={petUrl(recipe?.pet)} alt="" height={PETS_H} draggable={false} />
          {puppet}
          {(level.water ?? []).map(([a, b, y]) => <span key={a} class="adv-water" style={{ left: `${a - 8}px`, top: `${y}px`, width: `${b - a + 16}px` }}><i style={{ backgroundImage: `url("${pieceUrl('water')}")` }} /></span>)}
          {Array.from({ length: 14 }, (_, i) => <i key={i} ref={list('puffs', i)} class="adv-dust" />)}
          {Array.from({ length: 14 }, (_, i) => <i key={i} ref={list('bits', i)} class="adv-bit" />)}
        </div>
        {level.dark && !was.has(level.dark) && <div ref={set('dark')} class="adv-dark" data-dark><i /></div>}
      </div>
    </div>
  );
}

const Wind = ({ id, job, mood }) => (
  <div class={`adv-wind is-${mood}`} data-wind={id} style={{ left: `${job.x - 120}px`, top: `${job.y - 400 + (mood === 'asleep' ? NAP : 0)}px` }}>
    <div class="adv-wind-in">
      <img src={windUrl(mood)} data-face alt="" width="420" height="300" draggable={false} />
      {mood !== 'asleep' && <span class="adv-gusts"><i /><i /><i /></span>}
      {mood === 'asleep' && <b class="adv-zzz">z z z</b>}
    </div>
  </div>
);

/** What she made. Parts she can stand on move with the world; everything else stands beside the spot. */
function Made({ id, word, entry, thing, job, needs, els }) {
  const parts = thing?.parts ?? [];
  if (parts.length) {
    return (
      <div data-made={id}>
        {parts.map((p, i) => <div key={i} class="adv-made" ref={(el) => { els.parts[`${id}:${i}`] = el; }} style={at(p.x, p.kind === 'rope' ? p.top : p.y)}><div class="adv-made-in"><Part p={p} word={word} entry={entry} /></div></div>)}
      </div>
    );
  }
  if (needs === 'fly' || !job) return null;
  const art = thingArt(word, entry);
  const size = needs === 'eat' ? 104 : needs === 'light' ? 150 : needs === 'sleep' ? 190 : 128 * bulk(word);
  const h = art.src ? (size * art.h) / art.w : size;
  const place = { eat: [-70, 0], light: [40, -210], open: [-150, 0], warm: [-150, 0], play: [-150, 0], sleep: [86, 0] }[needs] ?? [0, 0];
  return (
    <div data-made={id} class="adv-made" style={at(job.x + place[0], job.y + place[1])}>
      <div class="adv-made-in"><span class={`adv-part ${needs === 'light' ? 'is-lit' : ''}`} style={{ left: `${-size / 2}px`, top: `${-h + 6}px` }}><Pic art={art} size={size} /></span></div>
    </div>
  );
}

/** Everything of the level that is there from the start. */
function Ground({ scene, els, list, done }) {
  const { level } = scene;
  const top = topUrl(scene.id);
  const fill = fillUrl(scene.id);
  const own = topPainted(scene.id);
  return (
    <>
      {(level.deco ?? []).map(([x, y, what], i) => <Deco key={`d${i}`} x={x} y={y} what={what} open={done.includes(DOOR_OF[what])} />)}
      {level.jobs?.['w-bear'] && <Bear job={level.jobs['w-bear']} fed={done.includes('w-bear')} />}
      {(level.plats ?? []).map(([x, y, wide, look], i) => <img key={`p${i}`} ref={list('plats', i)} class="adv-plat" src={platUrl(look ?? 'wood', wide)} alt="" width={wide} height="52" style={at(x, y - 3)} draggable={false} />)}
      {(level.movers ?? []).map((m, k) => {
        const i = (level.plats?.length ?? 0) + k;
        return <div key={`m${k}`} ref={list('plats', i)} class="adv-plat is-moving" style={at(m.x, m.y)}><img src={platUrl(m.look ?? 'leaf', m.w)} alt="" width={m.w} height="52" draggable={false} /></div>;
      })}
      {(level.swings ?? []).map((s, k) => {
        const i = (level.plats?.length ?? 0) + (level.movers?.length ?? 0) + k;
        const len = s.len ?? 300;
        return (
          <div key={`s${k}`} ref={list('plats', i)} class="adv-plat is-swing" style={at(s.x + s.w / 2, s.y - len)}>
            <i style={{ height: `${len}px`, left: `${-s.w / 2 + 16}px` }} /><i style={{ height: `${len}px`, left: `${s.w / 2 - 22}px` }} />
            <img src={platUrl(s.look ?? 'swing', s.w)} alt="" width={s.w} height="52" style={{ left: `${-s.w / 2}px`, top: `${len - 3}px` }} draggable={false} />
          </div>
        );
      })}
      {(level.swings ?? []).map((s, k) => <img key={`h${k}`} class="adv-hook" src={pieceUrl(`hook-${scene.id}`)} alt="" width="260" style={{ left: `${s.x + s.w / 2 - 130}px`, top: `${s.y - (s.len ?? 300) - 62}px` }} draggable={false} />)}
      {(level.sinks ?? []).map(([x, y, wide], k) => {
        const i = (level.plats?.length ?? 0) + (level.movers?.length ?? 0) + (level.swings?.length ?? 0) + k;
        return <div key={`k${k}`} ref={list('plats', i)} class="adv-plat is-moving" style={at(x, y)}><img src={platUrl(scene.id === 'woods' ? 'log' : scene.id === 'cave' ? 'stone' : 'cloud', wide)} alt="" width={wide} height="52" draggable={false} /></div>;
      })}
      {(level.ground ?? []).map(([a, b, y], i) => (
        <div key={`g${i}`} class={`adv-ground ${own ? 'is-painted' : ''}`} style={{ left: `${a}px`, top: `${y - (own ? 14 : 2)}px`, width: `${b - a}px`, height: `${DEPTH}px`, backgroundImage: `url("${top}"), url("${fill}")`, backgroundPosition: `${-(a % 160)}px 0, ${-(a % 200)}px ${own ? 20 : 0}px` }} />
      ))}
      {(level.bounce ?? []).map(([x, y], i) => <span key={`b${i}`} class="adv-bounce" style={{ left: `${x - 75}px`, top: `${y - 104}px` }}><img ref={list('bounce', i)} src={pieceUrl(scene.id === 'castle' ? 'drum' : 'mushroom')} alt="" width="150" height="110" draggable={false} /></span>)}
      {(level.clouds ?? []).map(([x, y, r, kind = 'soft'], i) => <span key={`c${i}`} class={`adv-cloud is-${kind}`} style={at(x - r * 1.45, y - r)}><img ref={list('clouds', i)} src={pieceUrl(`puff-${kind}`)} alt="" width={Math.round(r * 2.9)} draggable={false} /></span>)}
      {(level.stars ?? []).map(([x, y], i) => <span key={`t${i}`} ref={list('stars', i)} class="adv-star" style={{ left: `${x - 26}px`, top: `${y - 26}px`, '--i': i % 5 }}><img src={pieceUrl('star')} alt="" width="52" height="52" draggable={false} /></span>)}
    </>
  );
}

const Bear = ({ job, fed }) => (
  <div class={`adv-bear ${fed ? 'is-fed' : ''}`} data-bear style={{ left: `${job.x - 40}px`, top: `${job.y - 236}px` }}>
    <img src={pieceUrl('bear')} data-sleepy alt="" width="360" height="250" draggable={false} />
    <img src={pieceUrl('bear-happy')} data-happy alt="" width="360" height="250" draggable={false} />
  </div>
);

function Deco({ x, y, what, open }) {
  if (what === 'gate' || what === 'crystaldoor') {
    return (
      <div class={`adv-gate is-${what} ${open ? 'is-open' : ''}`} data-gate={what} style={{ left: `${x - 150}px`, top: `${y - 426}px` }}>
        <span class="adv-gate-hole"><img src={pieceUrl('gate')} data-door alt="" width="170" height="330" draggable={false} /></span>
        <img src={pieceUrl('arch')} alt="" width="300" height="430" draggable={false} />
      </div>
    );
  }
  const pic = {
    sign: [null, 0, 0], flowers: [null, 0, 0], hollow: [artUrl('prop-pine'), 260, 260], cavedoor: [artUrl('prop-cave'), 420, 420], caveexit: [artUrl('prop-cave'), 420, 420], party: [pieceUrl('party'), 420, 130],
  }[what];
  if (!pic?.[0]) return null;
  return <img class="adv-deco" data-deco={what} src={pic[0]} alt="" width={pic[1]} height={pic[2]} style={{ left: `${x - pic[1] / 2}px`, top: `${y - pic[2] + 10}px` }} draggable={false} />;
}

/** Every picture a scene shows, to load before it starts (art.js readyArt). */
export function sceneArt({ scene, made, words, recipe }) {
  const { level } = scene;
  const plats = [...(level.plats ?? []).map(([, , w, look]) => platUrl(look ?? 'wood', w)), ...(level.movers ?? []).map((m) => platUrl(m.look ?? 'leaf', m.w)), ...(level.swings ?? []).map((m) => platUrl(m.look ?? 'swing', m.w))];
  return [...new Set([
    farUrl(scene.id), nearUrl(scene.id), topUrl(scene.id), fillUrl(scene.id), petUrl(recipe?.pet), ...plats, pieceUrl('star'), pieceUrl('cloudlet'), pieceUrl(scene.id === 'castle' ? 'drum' : 'mushroom'),
    ...(level.water?.length ? [pieceUrl('water')] : []), ...(level.clouds?.length ? [pieceUrl('puff-soft'), pieceUrl('puff-storm')] : []), ...(level.swings?.length ? [pieceUrl(`hook-${scene.id}`)] : []),
    ...scene.spots.flatMap((s) => (WIND_MOOD[s.id] ? [windUrl(WIND_MOOD[s.id]), windUrl('happy'), windUrl('asleep')] : s.id === 'w-bear' ? [pieceUrl('bear'), pieceUrl('bear-happy')] : s.id === 'k-gate' || s.id === 'c-code' ? [pieceUrl('gate'), pieceUrl('arch')] : [])),
    ...Object.values(made).map((w) => words[w] && thingArt(w, words[w]).src),
  ])].filter(Boolean);
}
