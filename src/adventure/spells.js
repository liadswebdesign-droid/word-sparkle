// What her typed word does at a spot. Pure: the words come in, no page, no voice, nothing kept.
//
//   judge(text, spot, words, isReal) -> { is, word }
//     works   the spell book knows it and it does what the spot needs
//     known   the spell book knows it, but it is no help here: it comes by and is silly
//     close   almost a word that works (`word`): it sounds the same ("bote"), or it is one letter off, two for words of
//             6 letters and more
//     real    a real word the book does not know     none   no word at all
//   `word` is always a word of the spell book (null for real and none): nothing else she typed is ever said or shown.
//
// Articles, capitals, a plural s and spaces are forgiven; the letter keys have no space, so "aboat" is "a boat" too.

/** Her letters only, small. */
export const lettersOf = (text) => String(text).toLowerCase().replace(/[^a-z]/g, '');

const ARTICLES = ['a', 'an', 'the', 'some'];
/** The ways one typed word may stand in the book, the most exact first. */
function readings(text) {
  const t = lettersOf(text);
  const bare = [t, ...ARTICLES.filter((a) => t.startsWith(a) && t.length > a.length + 1).map((a) => t.slice(a.length))];
  const out = [];
  for (const b of bare) {
    out.push(b);
    if (b.endsWith('ies')) out.push(`${b.slice(0, -3)}y`);
    if (b.endsWith('ves')) out.push(`${b.slice(0, -3)}f`, `${b.slice(0, -3)}fe`);
    if (/(s|x|z|h|o)es$/.test(b)) out.push(b.slice(0, -2)); // "stares" is no star
    if (b.endsWith('s')) out.push(b.slice(0, -1));
    out.push(`${b}s`); // the book may have only the plural
  }
  return out;
}

/** Letters to add, take out, change or swap with the next one to get from a to b; stops counting above max. */
export function distance(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before = [];
  let last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    before = last;
    last = row;
  }
  return last[b.length];
}

// How a word sounds, roughly, whichever way she spells it: bote and boat are both "bOt". Capitals are the long vowels.
const SOUNDS = [
  [/(?<=[aeiou])se(?=s?$)/, 'ze'], [/igh/g, 'I'], [/^kn/, 'n'], [/^wr/, 'r'], [/tch/g, 'ch'], [/dge/g, 'j'], [/ph/g, 'f'], [/mb$/, 'm'], [/x/g, 'ks'], [/ck|q/g, 'k'], [/c(?=[eiy])/g, 's'], [/c(?!h)/g, 'k'],
  [/([aeiou])([bdfgjklmnpstvz])e(?=s?$)/g, (_, v, c) => v.toUpperCase() + c],
  [/oa|oe/g, 'O'], [/ai|ay/g, 'A'], [/ee|ea|ey$|ie$/g, 'E'], [/oo|ew|ue/g, 'U'], [/(?<=[^aeiou])y$/, (_, at) => (at > 2 ? 'E' : 'I')], [/([a-z])\1/g, '$1'],
];
export const soundOf = (w) => SOUNDS.reduce((s, [from, to]) => s.replace(from, to), w);
const beginsLike = (a, b) => soundOf(a)[0]?.replace('g', 'j') === soundOf(b)[0]?.replace('g', 'j'); // jirafe, giraffe

export const LONG_WORD = 6; // from this length on two letters may be off

export function judge(text, spot, words, isReal = () => false) {
  const has = (w) => Object.hasOwn(words, w);
  const does = (w) => words[w].does.includes(spot.needs);
  const read = readings(text);
  const known = read.filter(has);
  const works = known.find(does);
  if (works) return { is: 'works', word: works };
  if (known.length) return { is: 'known', word: known[0] };

  const typed = read[0];
  const real = read.some((w, i) => i < read.length - 1 && isReal(w));
  const sound = soundOf(typed);
  let best = null;
  for (const w of Object.keys(words)) {
    if (!does(w)) continue;
    const allowed = real ? 0 : w.length >= LONG_WORD ? 2 : 1; // a real word is what she means: "wind" is no slip for "wing"
    const off = typed.length > 2 && soundOf(w) === sound ? 0 : distance(typed, w, allowed);
    if (off > allowed || (w.length <= 2 && off) || (off === 2 && !beginsLike(w, typed))) continue;
    // the one that sounds like hers; as many letters off: the one that begins like hers, then the easier one
    const score = off * 100 + (w[0] === typed[0] ? 0 : 50) + (words[w].stage ?? 0);
    if (!best || score < best.score) best = { w, score };
  }
  if (best) return { is: 'close', word: best.w };
  return { is: real ? 'real' : 'none', word: null };
}

/** "a duck" -> ["a", "duck"]; the article is given when she types the word. */
export const articleOf = (entry) => entry.a.match(/^(an?|the|some) /i)?.[1] ?? null;
/** "A duck!" as the narrator says it. */
export const named = (entry) => `${entry.a[0].toUpperCase()}${entry.a.slice(1)}!`;
