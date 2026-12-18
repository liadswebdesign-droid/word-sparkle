// Words that sound exactly the same (American English). In hear-pick she only hears the word, so every spelling of the
// sound is right; in trap the sentence decides, so this list is not used there.
//
// homophones.json: `groups` = the words of one sound; `alone` = the typed hear-pick answers that were checked and have
// no second spelling. A test fails until every typed hear-pick answer of the content is in one of the two.
import data from './homophones.json';

const GROUP = new Map(data.groups.flatMap((g) => g.map((w) => [w, g])));
const ALONE = new Set(data.alone);

/** Another spelling of the same sound: soundsLike('sea', 'see'). The word itself is not its own homophone. */
export function soundsLike(a, b) {
  const [x, y] = [String(a).toLowerCase(), String(b).toLowerCase()];
  return x !== y && !!GROUP.get(x)?.includes(y);
}

/** Has somebody looked at this word for homophones? */
export const isChecked = (word) => GROUP.has(String(word).toLowerCase()) || ALONE.has(String(word).toLowerCase());
