// The adventure's content: the spell book and the chapters, with each scene's level in it. The build writes it to
// src/gen/adventure.json (words.json + chapter1.json + levels1.json, checked); while that file is missing, the small
// stand-in of fixture.js plays instead.
import levels1 from '../../content/adventure/levels1.json';
import { FIXTURE } from './fixture.js';

const built = Object.values(import.meta.glob('../gen/adventure.json', { eager: true }))[0];
const source = built?.default ?? built ?? FIXTURE;

/**
 * One shape for the rest of the engine, whichever way the build merged the level into the scene:
 *   { id, title, reward?, scenes: [{ id, mode, spots: [{ id, type, x, ... }], level }] }
 */
export function shapeChapter(chapter, levels = levels1) {
  return {
    ...chapter,
    scenes: chapter.scenes.map((scene) => {
      const level = scene.level ?? (scene.ground ? scene : levels.scenes[scene.id]);
      const at = (s) => s.x ?? level.spots?.[s.id] ?? levels.scenes[scene.id]?.spots[s.id];
      return { id: scene.id, mode: scene.mode, level, spots: (Array.isArray(scene.spots) ? scene.spots : []).map((s) => ({ ...s, x: at(s) })) };
    }),
  };
}

export const WORDS = source.words;
export const CHAPTERS = source.chapters.map((c) => shapeChapter(c));
export const chapterOf = (id) => CHAPTERS.find((c) => c.id === id) ?? CHAPTERS[0];
/** Is it the stand-in? (The stand-in puzzles come with it: see puzzle.js.) */
export const IS_FIXTURE = !built;
