// The word (or words) an item is about, so practice does not bring the same one back at once in another game
// (learner.nextItem). A sentence, a joke of many words or a silly story is about no single word: [].
import { typedPart } from './typed.js';

const lettersOnly = (text) => String(text ?? '').toLowerCase().replace(/[^a-z' ]/g, '').split(' ').filter(Boolean);

/** frog -> ['frog'], the hink-pink "crab cab" -> ['crab', 'cab'], a chain -> all its words. */
export function itemWords(item) {
  if (item.game === 'chain') return lettersOnly(item.words?.join(' '));
  if (item.answer) return lettersOnly(typedPart(item.answer));
  const text = item.game === 'read-pick' ? lettersOnly(item.text) : [];
  return text.length === 1 ? text : [];
}
