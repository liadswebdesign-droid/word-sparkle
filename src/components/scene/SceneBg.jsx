// The story scene behind a reading screen: the inside of the place the question belongs to (lib/scenes.js), plus a
// small place badge. The picture is pre-softened (no live blur or filter). When the scene changes, the new picture
// waits until it is decoded, then fades in over the old one (opacity only); the old one is dropped when the fade ends,
// so nothing animates and nothing extra is composited while she is reading.
// art: a picture to show instead of the scene's own (a quest room, public/art/<art>.webp); the badge still names the
// scene's place.
import { useEffect, useRef, useState } from 'preact/hooks';
import { SCENES, NEUTRAL_SCENE } from '../../lib/scenes.js';
import '../../styles/scene.css';

const BASE = import.meta.env.BASE_URL;

export function SceneBg({ scene, art, badge = true }) {
  const id = SCENES[scene] ? scene : NEUTRAL_SCENE;
  const src = art ? `${art}.webp` : SCENES[id].src;
  const [layers, setLayers] = useState(() => [{ src, n: 0, shown: false }]);
  const n = useRef(0);

  useEffect(() => {
    setLayers((ls) => {
      if (ls[ls.length - 1].src === src) return ls;
      const keep = ls.filter((l) => l.shown).slice(-1); // at most the last shown picture stays under the new one
      return [...keep, { src, n: ++n.current, shown: false }];
    });
  }, [src]);

  const reveal = (layer) => (img) => {
    if (!img || layer.shown || img.dataset.wait) return;
    img.dataset.wait = '1';
    const show = () => setLayers((ls) => ls.map((l) => (l.n === layer.n ? { ...l, shown: true } : l)));
    // decode off the main thread first, so the fade never starts on a half-drawn picture
    (img.decode ? img.decode() : Promise.resolve()).then(show, show);
  };
  const settle = (layer) => () => setLayers((ls) => (ls[ls.length - 1].n === layer.n ? ls.filter((l) => l.n === layer.n) : ls));

  return (
    <>
      <div class="scene-bg" aria-hidden="true">
        {layers.map((l) => (
          <img
            key={l.n} ref={reveal(l)} class={`scene-layer ${l.shown ? 'is-in' : ''}`} src={`${BASE}art/${l.src}`}
            alt="" width="1800" height="1200" decoding="async" draggable={false} onAnimationEnd={settle(l)}
          />
        ))}
      </div>
      {badge && <p key={id} class="scene-badge">{SCENES[id].label}</p>}
    </>
  );
}
