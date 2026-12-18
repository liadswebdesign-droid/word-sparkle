// The word she is typing, as pure steps (no DOM): useTyping.js drives it, TypeSlots.jsx draws it.
//
//   s = createTyping('big pig')      slots for the letters; the space between the words is not a slot
//   s = press(s, 'b')                her letter goes into the first empty slot (no room left: nothing happens)
//   s = erase(s)                     the last letter she typed comes out; a letter that stayed after a try does not
//   typedWord(s)                     'big pig': what stands in the slots, the space put back
//   s = lookAgain(s)                 after a wrong try: right letters in the right place stay, the others come out
//   s = nearly('bridge', 'brige')    she typed almost this word: its slots, with her right letters in their places
//
// grow: the row shows only what she typed (hear-pick, scramble, trap), until lookAgain() opens all its slots.
// createTyping('', { grow: true, max }) has no answer: she types any word she likes (the adventure's spells).
import { typedPart } from '../../lib/typed.js';

export const GROW_MAX = 12; // a growing row takes no more letters than this: it must fit the screen

const same = (a, b) => !!a && a.toLowerCase() === b.toLowerCase();

export function createTyping(answer, { grow = false, max = GROW_MAX } = {}) {
  const word = typedPart(answer);
  const goal = [...word.replace(/ /g, '')];
  return { word, goal, grow, max, slots: grow ? [] : goal.map(() => ''), kept: goal.map(() => false) };
}

/** Her letters that the word has in the same order stay, wherever she put them ("brige" keeps b r i _ g e). */
export function nearly(answer, typed) {
  const s = createTyping(answer);
  const a = s.goal.map((ch) => ch.toLowerCase());
  const b = [...typed.toLowerCase()];
  const len = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0)); // longest common part from (i, j) on
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) len[i][j] = a[i] === b[j] ? len[i + 1][j + 1] + 1 : Math.max(len[i + 1][j], len[i][j + 1]);
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (a[i] === b[j]) {
      s.slots[i] = a[i];
      s.kept[i] = true;
      i++;
      j++;
    } else if (len[i + 1][j] >= len[i][j + 1]) i++;
    else j++;
  }
  return s;
}

export function press(s, ch) {
  const at = s.slots.indexOf('');
  if (at < 0 && (!s.grow || s.slots.length >= (s.max ?? GROW_MAX))) return s;
  const slots = [...s.slots];
  slots[at < 0 ? slots.length : at] = ch.toLowerCase();
  return { ...s, slots };
}

export function erase(s) {
  const at = s.slots.findLastIndex((ch, i) => ch && !s.kept[i]);
  if (at < 0) return s;
  return { ...s, slots: s.grow ? s.slots.slice(0, at) : s.slots.map((ch, i) => (i === at ? '' : ch)) };
}

/**
 * The check key lights up: something of her own stands in the row, or the row is full. Full without a letter of her own
 * is "shipp" after a try: the second p came out and "ship" stands there, all hers.
 */
export const canCheck = (s) => s.slots.some((ch, i) => ch && !s.kept[i]) || (s.slots.length > 0 && !hasGap(s));
/** An open slot is still empty (never in a growing row: nobody told her how many letters there are). */
export const hasGap = (s) => s.slots.includes('');

/** Her letter as it is shown: a capital where the answer has one ("They're"), she never types it herself. */
export const shownLetter = (s, i) => (/[A-Z]/.test(s.goal[i] ?? '') ? s.slots[i].toUpperCase() : s.slots[i]);

/** The lengths of the answer's words: [3, 3] for "big pig" (one group of slots each). */
export const groupsOf = (s) => s.word.split(' ').map((w) => w.length);

export function typedWord(s) {
  const letters = s.slots.map((_, i) => shownLetter(s, i));
  if (s.grow) return letters.join('');
  let at = 0;
  return groupsOf(s).map((n) => letters.slice(at, (at += n)).join('')).join(' ');
}

/** One word as it stands in the sentence's gap (trap): a hole between two letters shows ("we_ther"), the open end does not. */
export const shownWord = (s) => s.slots.map((ch, i) => (ch ? shownLetter(s, i) : '_')).join('').replace(/_+$/, '');

export const isAnswer = (s) => typedWord(s).toLowerCase() === s.word.toLowerCase();

/** After a wrong try every slot of the word is open. all: nothing stays (she types the whole word after the model). */
export function lookAgain(s, { all = false } = {}) {
  const kept = s.goal.map((ch, i) => !all && same(s.slots[i], ch));
  return { ...s, grow: false, kept, slots: s.goal.map((_, i) => (kept[i] ? s.slots[i] : '')) };
}
