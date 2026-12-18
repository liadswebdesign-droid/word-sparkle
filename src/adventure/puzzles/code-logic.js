// The crystal door: signs stand for letters (pure, no DOM). Code.jsx draws it, the content build proves it.
//
//   key      [['star', 'm'], ...]   what is written on the wall, left to right
//   solved   [{ word, signs }]      words that are already worked out: their signs show more letters (band 5)
//   rule     { shift: 1, back: true }   the wall plays a trick (band 8). shift: take the letter that many places further
//            right on the wall (minus = left); back: the signs on the door go from right to left
//   door     ['sun', 'star', ...]   the signs of the secret word, left to right on the door
//   answer   the word she types

/** The letter a sign really stands for, or null when nothing on the wall tells. */
export function letterOf({ key, solved = [], rule = {} }, sign) {
  const at = key.findIndex(([s]) => s === sign);
  if (at >= 0) return key[at + (rule.shift ?? 0)]?.[1] ?? null;
  for (const { word, signs } of solved) {
    const k = signs.indexOf(sign);
    if (k >= 0) return word[k];
  }
  return null;
}

/** The sign on the door that gives letter i of the word. */
export const signAt = ({ door, rule = {} }, i) => (rule.back ? door[door.length - 1 - i] : door[i]);
/** The place on the door of letter i of the word (and the other way round). */
export const placeOf = ({ door, rule = {} }, i) => (rule.back ? door.length - 1 - i : i);

/** The word on the door, worked out from what is on the screen; '?' for a letter nothing tells. */
export const decode = (puzzle) => puzzle.door.map((_, i) => letterOf(puzzle, signAt(puzzle, i)) ?? '?').join('');

export const isRight = (puzzle, typed) => String(typed).trim().toLowerCase() === puzzle.answer.toLowerCase();

/**
 * What is wrong with a code, in words; [] when it is good. isWord: a real word? The wall may not spell one without its
 * trick (she would type it and be puzzled).
 */
export function codeProblems(puzzle, isWord = () => false) {
  const bad = [];
  const { key, solved = [], rule = {}, door, answer } = puzzle;
  const dup = (list) => list.find((x, i) => list.indexOf(x) !== i);
  if (dup(key.map(([s]) => s))) bad.push(`the sign "${dup(key.map(([s]) => s))}" is on the wall twice`);
  if (dup(key.map(([, l]) => l))) bad.push(`the letter "${dup(key.map(([, l]) => l))}" is on the wall twice`);
  for (const { word, signs } of solved) if (word.length !== signs.length) bad.push(`"${word}" and its signs are not equally long`);
  // one sign, one letter: everything the wall and the solved words say must agree
  const says = new Map();
  for (const [s, l] of [...key, ...solved.flatMap(({ word, signs }) => signs.map((s, i) => [s, word[i]]))]) {
    if (says.has(s) && says.get(s) !== l) bad.push(`the sign "${s}" stands for "${says.get(s)}" and for "${l}"`);
    says.set(s, l);
  }
  const word = decode(puzzle);
  if (word !== answer) bad.push(`the door reads "${word}", not "${answer}"`);
  if (solved.length) {
    if (solved.some((s) => s.word === answer)) bad.push('the secret word stands on the wall');
    for (const s of solved) if (!s.signs.some((x) => door.includes(x) && !key.some(([k]) => k === x))) bad.push(`"${s.word}" does not help: the wall already shows its letters`);
  }
  if (rule.shift || rule.back) {
    const plain = decode({ ...puzzle, rule: {} });
    if (plain === answer) bad.push('the rule changes nothing');
    else if (isWord(plain)) bad.push(`without the rule the door reads "${plain}", a real word`);
  }
  return bad;
}
