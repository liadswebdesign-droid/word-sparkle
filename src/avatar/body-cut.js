// The picture of her without her legs (AvatarImg part 'body', adventure/turn.js): a few layers also hold a piece of her
// standing legs, which is cut away. What stays is a polygon in canvas px; undefined = the whole layer.
import { AVATAR_CANVAS, LEGS } from './recipe.js';

const [W, H] = [AVATAR_CANVAS.width, AVATAR_CANVAS.height];
const BASE = [[0, 0], [W, 0], [W, H], [LEGS.right, H], [LEGS.right, LEGS.top], [LEGS.left, LEGS.top], [LEGS.left, H], [0, H]];
const upTo = (y) => [[0, 0], [W, 0], [W, y], [0, y]];
const OUTFIT = {
  'avatar/outfit-popstar.webp': [[0, 0], [W, 0], [W, H], [263, H], [263, 507], [246, 518], [246, H], [0, H]], // the line between her legs
  'avatar/outfit-pyjamas.webp': upTo(526), // the outline where the jacket layer ends and the trousers layer takes over
};
const ANY_OUTFIT = upTo(620); // the longest hem is at 602; a stray dot lies lower

export const bodyCut = (kind, file) => {
  if (kind === 'base' || kind === 'outfit-skin') return BASE;
  return kind === 'outfit' ? OUTFIT[file] || ANY_OUTFIT : undefined;
};
