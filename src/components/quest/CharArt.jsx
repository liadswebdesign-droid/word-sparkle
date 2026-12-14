// A story character's picture (public/art/char-<id>.webp). Ids are the content's speakers: unicorn, muddler,
// friend-1..friend-3 (placeholder names until the girls choose, PLAN D5; never a brand).
const BASE = import.meta.env.BASE_URL;
const SIZE = {
  unicorn: [763, 1024], muddler: [943, 1024], 'friend-1': [683, 1024], 'friend-2': [683, 1024], 'friend-3': [643, 1024],
};
export const isCharacter = (id) => Object.hasOwn(SIZE, id);

/** Spoken name of a speaker (narrated only). */
export const SPEAKER_NAME = { unicorn: 'Unicorn', muddler: 'The Muddler', 'friend-1': 'Your friend', 'friend-2': 'Your friend', 'friend-3': 'Your friend' };

export function CharArt({ id, height = 300, class: cls = '' }) {
  const [w, h] = SIZE[id] ?? SIZE.unicorn;
  return (
    <img class={`quest-char ${cls}`} src={`${BASE}art/char-${isCharacter(id) ? id : 'unicorn'}.webp`} alt=""
      width={Math.round((w / h) * height)} height={height} draggable={false} />
  );
}
