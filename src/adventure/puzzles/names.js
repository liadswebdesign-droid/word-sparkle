// The things a puzzle can show, by id: what they are called (said aloud, never shown) and their picture (art = a painted
// file in public/art, else the emoji). Also read by the content build (scripts/adventure-lib.mjs).
const T = (one, many, pic, art) => ({ one, many, pic, art });
export const THINGS = {
  bell: T('a bell', 'bells', '🔔', 'prop-bell'), kite: T('a kite', 'kites', '🪁', 'prop-kite'), lamp: T('a lamp', 'lamps', '🏮', 'prop-lantern'),
  nest: T('a nest', 'nests', '🥚', 'prop-nest'), drum: T('a drum', 'drums', '🥁', 'prop-drum'), flag: T('a flag', 'flags', '🚩', 'prop-flag'),
  web: T('a web', 'webs', '🕸️'), swing: T('a swing', 'swings', '🎠'), bird: T('a bird', 'birds', '🐦'),
  bug: T('one bug', 'bugs', '🐞'), acorn: T('one acorn', 'acorns', '🌰'), snail: T('one snail', 'snails', '🐌'),
  hat: T('a hat', 'hats', '👒'), map: T('a map', 'maps', '🗺️', 'prop-map'), bag: T('a bag', 'bags', '🎒'), cup: T('a cup', 'cups', '☕', 'prop-cup'),
  bat: T('a bat', 'bats', '🦇'), jet: T('a jet', 'jets', '✈️'), robot: T('a robot', 'robots', '🤖'), rocket: T('a rocket', 'rockets', '🚀'),
  sock: T('a sock', 'socks', '🧦'), sandwich: T('a sandwich', 'sandwiches', '🥪'), star: T('a star', 'stars', '⭐'), sun: T('a sun', 'suns', '☀️'),
  key: T('a key', 'keys', '🔑', 'prop-key'), fish: T('a fish', 'fish', '🐟'),
};
/** 'star2' -> the star's picture and name. */
export const thingOf = (id) => THINGS[id.replace(/\d+$/, '')];

/** The signs on the crystals (drawn in art.jsx). */
export const SIGNS = ['star', 'moon', 'heart', 'drop', 'sun', 'bolt', 'leaf', 'ring', 'square', 'triangle', 'wave', 'plus', 'flower', 'crown', 'fish', 'eye'];
