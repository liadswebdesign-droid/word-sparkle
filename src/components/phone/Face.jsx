// A friend's round face: the top of the character art, cropped into a circle.
import { CHARACTERS } from '../../lib/messages.js';

const BASE = import.meta.env.BASE_URL;

export function Face({ from, size = 56 }) {
  const c = CHARACTERS[from] || CHARACTERS.unicorn;
  return <span class="face" role="img" aria-label={c.name} style={{ '--face': size + 'px', '--art': `url(${BASE}${c.art})` }} />;
}
