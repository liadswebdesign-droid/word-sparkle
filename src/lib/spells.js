// Word-spells (PLAN T4.2): a word she has mastered that names something to DO becomes a spell. In her room she taps
// it in the spell book and her avatar (and sometimes the pet) does it. Only mastered words ever appear.
import { masteredWords } from './rewards.js';

// action -> { ms: how long it plays, face: her expression, emote: a small thing floating above her, pet: the pet joins }.
export const ACTIONS = Object.freeze({
  jump: { ms: 1200, face: 'giggle', emote: 'twinkle', pet: true },
  hop: { ms: 1300, face: 'giggle', emote: null, pet: true },
  spin: { ms: 1300, face: 'giggle', emote: 'twinkle', pet: true },
  nap: { ms: 2600, face: 'happy', emote: 'zzz', pet: false },
  sit: { ms: 2000, face: 'happy', emote: null, pet: false },
  run: { ms: 1700, face: 'giggle', emote: null, pet: false },
  dig: { ms: 2000, face: 'happy', emote: 'dirt', pet: true },
  wave: { ms: 1800, face: 'giggle', emote: 'twinkle', pet: true },
  sing: { ms: 2400, face: 'giggle', emote: 'note', pet: true },
  clap: { ms: 1500, face: 'giggle', emote: 'twinkle', pet: true },
  dance: { ms: 2400, face: 'giggle', emote: 'note', pet: true },
  hug: { ms: 1800, face: 'giggle', emote: 'twinkle', pet: false },
  swim: { ms: 2200, face: 'giggle', emote: 'twinkle', pet: false },
  fly: { ms: 2200, face: 'giggle', emote: 'twinkle', pet: true },
});

// The words (and their -ed / -ing forms) that cast each spell. A small map, easy to grow.
const FORMS = {
  jump: ['jump', 'jumped', 'jumping', 'jumps'],
  hop: ['hop', 'hopped', 'hopping', 'hops'],
  spin: ['spin', 'spun', 'spinning', 'spins'],
  nap: ['nap', 'napped', 'napping', 'naps'],
  sit: ['sit', 'sat', 'sitting', 'sits'],
  run: ['run', 'ran', 'running', 'runs'],
  dig: ['dig', 'dug', 'digging', 'digs'],
  wave: ['wave', 'waved', 'waving', 'waves'],
  sing: ['sing', 'sang', 'singing', 'sings'],
  clap: ['clap', 'clapped', 'clapping', 'claps'],
  dance: ['dance', 'danced', 'dancing', 'dances'],
  hug: ['hug', 'hugged', 'hugging', 'hugs'],
  swim: ['swim', 'swam', 'swimming', 'swims'],
  fly: ['fly', 'flew', 'flying', 'flies'],
};
export const SPELL_WORDS = Object.freeze(
  Object.fromEntries(Object.entries(FORMS).flatMap(([action, words]) => words.map((w) => [w, action]))),
);
export const actionOf = (word) => SPELL_WORDS[String(word).toLowerCase()] ?? null;

/** The spells she can cast: her mastered words that have an action, in the order she mastered them. [{ word, action }] */
export function knownSpells(storage, items) {
  return masteredWords(storage, items).filter((m) => actionOf(m.word)).map((m) => ({ word: m.word, action: actionOf(m.word) }));
}
