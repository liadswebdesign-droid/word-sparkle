// <AvatarImg recipe={...} expr="giggle" size={px} />: the route-C avatar (PLAN.md T1.4). WebP layers drawn on one
// shared 512x768 canvas (art/pipeline/build_avatar.py), stacked as absolutely positioned <img>s in manifest order.
// `size` is the drawn height in px. The box has its final size before any image loads (no layout shift), and the
// figure fades in only once every layer of the first recipe has loaded or failed, so a lazy or slow load never
// shows a half-dressed avatar. Later part swaps replace one layer in place. A hat may rise above the box (up to
// ~10% of `size`): the box does not clip, so leave that room above it in the layout. `thumb`: draw the small copies
// in avatar/thumb/ (384 px wide, same canvas and aspect; art/pipeline/closet_thumbs.py) for small pictures such as
// closet tiles, so the device does not decode 512 x 768 layers to paint a 185 px figure. `blink`: she blinks now and
// then (an eyelid layer over the face, shown by a CSS animation); pick the face with exprFor(event) (avatar/expr.js).
// `part`: 'body' = all of her but her legs, 'legs' = only the layers her legs are in (recipe.js avatarLayers); the
// caller clips the legs picture to the leg it wants.
import { useRef, useState } from 'preact/hooks';
import { AVATAR_CANVAS, LEGS, avatarLayers } from '../avatar/recipe.js';
import '../avatar/avatar-img.css';

const BASE = import.meta.env.BASE_URL;
export const thumbFile = (file) => file.replace('avatar/', 'avatar/thumb/');
export { EXPRESSIONS, exprFor } from '../avatar/expr.js';

// `part` 'body': a few layers also hold a piece of her standing legs, which is cut away (canvas px).
const clip = (...points) => ({ clipPath: `polygon(${points.map(([x, y]) => `${((100 * x) / AVATAR_CANVAS.width).toFixed(2)}% ${((100 * y) / AVATAR_CANVAS.height).toFixed(2)}%`).join(', ')})` });
const [W, H] = [AVATAR_CANVAS.width, AVATAR_CANVAS.height];
const BASE_BODY = clip([0, 0], [W, 0], [W, H], [LEGS.right, H], [LEGS.right, LEGS.top], [LEGS.left, LEGS.top], [LEGS.left, H], [0, H]);
const upTo = (y) => clip([0, 0], [W, 0], [W, y], [0, y]);
const OUTFIT_BODY = {
  'avatar/outfit-popstar.webp': clip([0, 0], [W, 0], [W, H], [263, H], [263, 507], [246, 518], [246, H], [0, H]), // the line between her legs
  'avatar/outfit-pyjamas.webp': upTo(526), // the outline where the jacket layer ends and the trousers layer takes over
};
const ANY_OUTFIT_BODY = upTo(620); // the longest hem is at 602; a stray dot lies lower
const bodyClip = (kind, file) => {
  if (kind === 'base' || kind === 'outfit-skin') return BASE_BODY;
  return kind === 'outfit' ? OUTFIT_BODY[file] || ANY_OUTFIT_BODY : undefined;
};

export function AvatarImg({ recipe, expr, size = 600, lazy = false, thumb = false, blink = false, part, class: cls = '', title }) {
  const layers = avatarLayers(recipe, expr, { blink, part });
  // Blink: the closed-eyelid layer is always loaded but hidden; a CSS animation shows it for ~140 ms every few
  // seconds (no timers, no re-renders). Each avatar gets its own rhythm so two girls never blink in step.
  const rhythm = useRef(null);
  if (blink && !rhythm.current) rhythm.current = { dur: 3.6 + Math.random() * 2.2, delay: -Math.random() * 4 };
  const width = Math.round((size * AVATAR_CANVAS.width) / AVATAR_CANVAS.height);
  // Files that finished (loaded or failed). Once the first full set is in, the avatar stays shown.
  const done = useRef(new Set());
  const shown = useRef(false);
  const [, rerender] = useState(0);
  const settle = (file) => {
    if (done.current.has(file)) return;
    done.current.add(file);
    if (!shown.current) rerender((n) => n + 1);
  };
  // Count a layer once it is decoded (not just loaded), so all layers paint in the same frame. An image can
  // finish from cache before its handler is attached: check `complete` on mount too.
  const decoded = (el, file) => (el.decode ? el.decode() : Promise.resolve()).catch(() => {}).then(() => settle(file));
  const refFor = (file) => (el) => { if (el && el.complete && !done.current.has(file)) decoded(el, file); };
  if (layers.every((l) => done.current.has(l.file))) shown.current = true;
  const ready = shown.current;

  return (
    <span
      class={`avatar-img ${ready ? 'is-ready' : ''} ${cls}`}
      style={{ width: `${width}px`, height: `${size}px` }}
      role="img"
      aria-label={title || 'avatar'}
    >
      {layers.map(({ kind, file, top, height }) => (
        <img
          key={kind}
          ref={refFor(file)}
          src={BASE + (thumb ? thumbFile(file) : file)}
          width={width}
          height={height ? Math.round((size * height) / AVATAR_CANVAS.height) : size}
          class={kind === 'blink' ? 'avatar-blink' : undefined}
          style={top ? { top: `${(100 * top) / AVATAR_CANVAS.height}%`, height: `${(100 * height) / AVATAR_CANVAS.height}%` }
            : kind === 'blink' ? { animationDuration: `${rhythm.current.dur}s`, animationDelay: `${rhythm.current.delay}s` }
              : part === 'body' ? bodyClip(kind, file) : undefined}
          alt=""
          draggable={false}
          decoding="async"
          loading={lazy ? 'lazy' : 'eager'}
          onLoad={(e) => decoded(e.currentTarget, file)}
          onError={() => settle(file)}
        />
      ))}
    </span>
  );
}
