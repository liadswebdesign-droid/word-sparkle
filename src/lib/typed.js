// Which reading items she answers by typing on the app's own letter keyboard (PLAN T5B.1), and the part she types.
// Everything else is still picked. Nonsense words stay picks (they have no one right spelling), and so do the placement
// probes (the check measures reading, not spelling).
export const TYPED_GAMES = ['hear-pick', 'scramble', 'trap', 'riddle', 'hink-pink'];
const ARTICLE = /^(?:an?|the)\s+(?=\S)/i;

/** The part of the answer she types: "a glove" -> "glove" (the article is shown to her). */
export const typedPart = (answer) => String(answer ?? '').trim().replace(ARTICLE, '');

export function isTyped(item) {
  if (!item || item.placement || item.kind === 'nonsense' || !TYPED_GAMES.includes(item.game)) return false;
  const word = typedPart(item.answer);
  // a hink-pink is a pair of words; every other typed answer is one word of two letters or more
  return (item.game === 'hink-pink' ? /^[a-z']+ [a-z']+$/i : /^[a-z][a-z']+$/i).test(word);
}
