// Her body in the adventure (all of her but the legs), on a canvas that shows one of the looks of turn.js. view.js calls
// api.show(look) every frame; it draws only when the look changes. The looks of a face are made once, one by one between
// frames, and kept for the next scene. Until the first face is ready (and if it ever fails) the usual picture stands in.
import { useEffect, useRef, useState } from 'preact/hooks';
import { AvatarImg, thumbFile } from '../components/AvatarImg.jsx';
import { bodyCut } from '../avatar/body-cut.js';
import { AVATAR_CANVAS, avatarLayers, serialize } from '../avatar/recipe.js';
import { BOTTOM, LOOKS, TOP, lookAt, warp } from './turn.js';

const { width: W, height: H } = AVATAR_CANVAS;
const PX = 384; // as wide as the thumb pictures
const K = PX / W;
const PX_H = Math.round((BOTTOM - TOP) * K);
const FACES = ['happy', 'giggle', 'wow']; // the faces World.jsx shows
const share = (px, of) => `${((100 * px) / of).toFixed(3)}%`;
const BOX = { left: 0, top: share(TOP, H), width: '100%', height: share(BOTTOM - TOP, H) };

const nextFrame = () => new Promise((r) => setTimeout(r, 16));
const load = async (file) => {
  const img = new Image();
  img.src = import.meta.env.BASE_URL + thumbFile(file);
  await img.decode();
  return img;
};

async function drawLooks(recipe, expr) {
  const layers = avatarLayers(recipe, expr, { part: 'body' });
  const pics = await Promise.all(layers.map((l) => load(l.file).catch(() => null))); // a layer that fails is left out, as in AvatarImg
  const canvas = document.createElement('canvas');
  canvas.width = PX;
  canvas.height = PX_H;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.setTransform(K, 0, 0, K, 0, -TOP * K);
  layers.forEach(({ kind, file, top = 0, height = H }, i) => {
    if (!pics[i]) return;
    const cut = bodyCut(kind, file);
    g.save();
    if (cut) { g.beginPath(); cut.forEach(([x, y]) => g.lineTo(x, y)); g.clip(); }
    g.drawImage(pics[i], 0, top, W, height);
    g.restore();
  });
  const front = g.getImageData(0, 0, PX, PX_H);
  const looks = [];
  for (const look of LOOKS) {
    await nextFrame();
    const one = new ImageData(PX, PX_H);
    warp(front.data, one.data, PX, PX_H, look);
    looks.push(one);
  }
  return looks;
}

let made = { who: '', faces: new Map() }; // one girl at a time: expr -> promise of her looks
function looksOf(recipe, expr) {
  const who = serialize(recipe);
  if (made.who !== who) made = { who, faces: new Map() };
  const { faces } = made;
  if (!faces.has(expr)) faces.set(expr, drawLooks(recipe, expr).catch((e) => { faces.delete(expr); throw e; }));
  return faces.get(expr);
}

export function TurnBody({ recipe, expr, size, api }) {
  const canvas = useRef(null);
  const state = useRef({ looks: null, look: 1, drawn: null }).current;
  const [ready, setReady] = useState(false);
  const draw = () => {
    const pic = state.looks?.[lookAt(state.look)];
    if (!pic || pic === state.drawn || !canvas.current) return;
    canvas.current.getContext('2d').putImageData(pic, 0, 0);
    state.drawn = pic;
  };
  useEffect(() => {
    api({ show: (look) => { state.look = look; draw(); } });
    return () => api(null);
  }, []);
  useEffect(() => {
    let live = true;
    const show = (looks) => { if (live) { state.looks = looks; draw(); setReady(true); } };
    // the other faces follow once she stands there, one after the other
    const rest = async () => { for (const f of FACES) if (live) await looksOf(recipe, f); };
    looksOf(recipe, expr).then(show).then(rest).catch(() => {});
    return () => { live = false; };
  }, [recipe, expr]);
  return (
    <div class="adv-torso">
      {!ready && <AvatarImg recipe={recipe} expr={expr} part="body" size={size} thumb title="" />}
      <canvas ref={canvas} class={`adv-turn ${ready ? 'is-ready' : ''}`} style={BOX} width={PX} height={PX_H} />
    </div>
  );
}
