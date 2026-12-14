// Grapheme sounds for sound-it-out (BP-D hint 2 and tap-for-help): what the voice says for each grapheme, and the
// sequence runner that lights one grapheme at a time while its sound plays.
// Each grapheme plays its recorded clip (soundClip: "g:sh" in lib/voice-index.json, Jessica saying "Shhh, like in
// ship." the audition's "words" pattern, art/pipeline/voice_lines.mjs). SOUND is the device-voice fallback: it cannot
// say a bare phoneme, so each sound is a spelling the voice reads close to it ("sss", "ih", "buh").
import { sayAndWait } from '../../lib/audio.js';

const SOUND = {
  a: 'ah', e: 'eh', i: 'ih', o: 'aw', u: 'uh',
  b: 'buh', c: 'kuh', d: 'duh', f: 'fff', g: 'guh', h: 'huh', j: 'juh', k: 'kuh', l: 'lll', m: 'mmm', n: 'nnn',
  p: 'puh', r: 'rrr', s: 'sss', t: 'tuh', v: 'vvv', w: 'wuh', x: 'ks', y: 'yuh', z: 'zzz', qu: 'kwuh',
  ff: 'fff', ll: 'lll', ss: 'sss', zz: 'zzz', ck: 'kuh', sh: 'shhh', th: 'thhh', ch: 'chuh', wh: 'wuh', ph: 'fff',
  ng: 'ng', nk: 'nk', tch: 'chuh', dge: 'juh', kn: 'nnn', wr: 'rrr', mb: 'mmm', gn: 'nnn', gh: 'guh',
  a_e: 'ay', e_e: 'ee', i_e: 'eye', o_e: 'oh', u_e: 'you', ce: 'sss', ge: 'juh', se: 'zzz', ve: 'vvv', ze: 'zzz',
  ild: 'iled', ind: 'eyend', old: 'old', olt: 'olt',
  ar: 'ar', or: 'or', ore: 'or', er: 'er', ir: 'er', ur: 'er', ire: 'eyer', ure: 'yoor',
  ai: 'ay', ay: 'ay', ee: 'ee', ea: 'ee', ey: 'ee', oa: 'oh', ow: 'oh', oe: 'oh', ie: 'eye', igh: 'eye',
  oo: 'oo', ew: 'oo', ui: 'oo', ue: 'oo', au: 'aw', aw: 'aw', augh: 'aw', oi: 'oy', oy: 'oy', ou: 'ow', our: 'our',
  air: 'air', are: 'air', ear: 'ear', eer: 'ear', eigh: 'ay', ei: 'ay', ough: 'aw',
  '-s': 'sss', "'s": 'sss', '-es': 'iz', '-ed': 'd', '-ing': 'ing', '-le': 'ul', '-er': 'er', '-est': 'est',
  '-ly': 'lee', '-less': 'less', '-ful': 'ful', '-tion': 'shun', '-sion': 'zhun', '-ture': 'cher', '-or': 'er',
  '-ist': 'ist', '-ish': 'ish', '-y': 'ee', '-ness': 'ness', '-ment': 'ment', '-able': 'uh bull', '-ible': 'uh bull',
  'un-': 'un', 'pre-': 'pree', 're-': 'ree', 'dis-': 'dis', 'uni-': 'you nee', 'bi-': 'by', 'tri-': 'try',
};

/** What the voice says for one span of a word. y as a vowel: "ee" at the end of a longer word, "eye" otherwise. */
export function soundOf(span, word = '') {
  const finalY = span.g === 'y' && word.length > 1 && span.idx?.[0] === word.length - 1;
  if (span.g === 'y-vowel' || finalY) return word.length > 3 ? 'ee' : 'eye';
  if (SOUND[span.g]) return SOUND[span.g];
  return span.g.replace(/[^a-z]/gi, '') || null;
}

/** The recorded clip for one span ('g:sh', 'g:y-vowel-ee'), or null for a whole-word span (a heart word). */
export function soundClip(span, word = '') {
  const finalY = span.g === 'y' && word.length > 1 && span.idx?.[0] === word.length - 1;
  if (span.g === 'y-vowel' || finalY) return word.length > 3 ? 'g:y-vowel-ee' : 'g:y-vowel-eye';
  return SOUND[span.g] ? `g:${span.g}` : null;
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const LIT_MIN_MS = 450;

/**
 * Sound out a word: for each span, onLight(k) then its sound; onLight(null) at the end. alive() is checked
 * between sounds so a new tap or a screen change stops the sequence. Resolves true when it ran to the end.
 */
export async function soundOut(word, spans, { onLight, alive = () => true, gap = 140 } = {}) {
  for (let k = 0; k < spans.length; k++) {
    if (!alive()) return false;
    const s = soundOf(spans[k], word);
    if (!s) continue;
    onLight?.(k);
    // each grapheme stays lit long enough to see, even when the voice is fast or missing
    await Promise.all([sayAndWait(s, { rate: 0.75, clip: soundClip(spans[k], word) }), pause(LIT_MIN_MS)]);
    await pause(gap);
  }
  if (alive()) onLight?.(null);
  return alive();
}

/**
 * The whole word. Nonsense ("alien") words go by sounds first, then blended: the device voice mispronounces many of
 * them as a nearby real word (heard "blad" -> "Vlad", "fosp" -> "FASB" on a desktop voice), so the sounds carry the
 * truth and the blend is a bonus.
 */
export async function sayWord(word, spans, { nonsense = false, onLight, alive = () => true } = {}) {
  if (nonsense) {
    const ok = await soundOut(word, spans, { onLight, alive, gap: 60 });
    if (!ok) return false;
  }
  if (!alive()) return false;
  await sayAndWait(word, { rate: 0.8 });
  return alive();
}
