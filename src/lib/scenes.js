// Story scenes behind the reading games: the inside of the place a question belongs to (PLAN §3, STYLE.md 6.2).
// One scene per place on the town map (lib/places.js zones 0-5) plus the town square, a neutral scene for the
// Muddler's test and for practice above zone 5. The pictures are pre-softened (art/pipeline/scenes.py): no live blur.
import { PLACES } from './places.js';

/** id -> { src (under public/art), label (the small badge, drawn by the app in Fredoka) }. */
export const SCENES = {
  'book-tower': { src: 'scene-book-tower.webp', label: 'The book tower' },
  'bun-hut': { src: 'scene-bun-hut.webp', label: 'The bun hut' },
  'frog-pond': { src: 'scene-frog-pond.webp', label: 'The frog pond' },
  stage: { src: 'scene-stage.webp', label: 'The stage' },
  'magic-school': { src: 'scene-magic-school.webp', label: 'The magic school' },
  'island-shop': { src: 'scene-island-shop.webp', label: 'The island shop' },
  town: { src: 'scene-town.webp', label: 'The town square' },
};

export const NEUTRAL_SCENE = 'town';

/** The scene of a zone: its place's inside for zones 0-5, the town square for anything else. */
export function sceneOfZone(zone) {
  const art = PLACES.find((p) => p.zone === zone)?.art;
  const id = art ? art.replace(/\s+/g, '-') : null;
  return id && SCENES[id] ? id : NEUTRAL_SCENE;
}

/** The scene of a practice item: the place of its zone, or of her stage when the item has none. */
export function sceneOfItem(item, stage) {
  const z = Number.isInteger(item?.zone) ? item.zone : Number.isInteger(item?.stage) ? item.stage : stage;
  return sceneOfZone(z);
}
