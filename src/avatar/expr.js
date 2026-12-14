// Expressions of the route-C avatar and which one a moment calls for. The room (and anything else) asks
// exprFor(event) instead of hard-coding faces, so a new expression changes one table.
//   walk-start -> wow, walk -> happy, arrive -> wink, spell -> proud, oops -> oops, yay -> giggle; anything else -> happy.
// A face missing from the manifest falls back to the recipe's resting face (avatarLayers), so this never breaks a look.
export const EXPRESSIONS = Object.freeze(['happy', 'giggle', 'oops', 'wow', 'wink', 'proud']);

const BY_EVENT = Object.freeze({
  'walk-start': 'wow',
  walk: 'happy',
  arrive: 'wink',
  spell: 'proud',
  oops: 'oops',
  yay: 'giggle',
});

export const exprFor = (event) => BY_EVENT[event] ?? 'happy';

/** Expressions whose eyes are open in the usual place, so the blink overlay (closed eyelids) fits them. Wow's eyes
 *  open wider than the lid (a short surprise anyway); giggle, wink and proud already have closed, smiling eyes. */
export const BLINKS = Object.freeze(['happy', 'oops']);
