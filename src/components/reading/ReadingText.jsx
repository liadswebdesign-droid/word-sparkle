// <ReadingText text words? .../>: what the child reads (STYLE.md 4.3). Andika, big, true left-to-right, ink on cream.
// Every word is a button: tap it for help (BP-D "tap for help while reading"):
//   - a heart word is said at once;
//   - a word she has mastered first gets "You know this one, try it!";
//   - otherwise the first tap sounds it out (each grapheme lights gold while its sound plays), the next tap says the
//     whole word with a gold glow. Nonsense words are said by sounds, then blended (see sounds.js).
// onTap(wordIndex) fires on every tap; the game counts distinct words for `tappedWords`.
// Hints come from outside: `glow` (the tricky grapheme, gold glow, never red), `lit` (one grapheme lit during a
// sound-out), `gold` (words that glow gold: being read / already read).
import { Fragment } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { say, hush } from '../../lib/audio.js';
import { tokenize, wordInfos } from './graphemes.js';
import { soundOut, sayWord } from './sounds.js';
import '../../styles/games.css';

export const KNOWN_LINE = 'You know this one, try it!';

/** Font size class from STYLE.md 4.3: one word or stage 0-2 -> xl (40), stage 3-5 sentences -> lg (32), else md (28). */
export function readSize(infos, stage) {
  if (infos.length <= 1) return 'xl';
  if ((stage ?? 0) <= 2) return 'xl';
  if ((stage ?? 0) <= 5) return 'lg';
  return 'md';
}

/**
 * @param {object} p
 * @param {string} p.text
 * @param {Array} [p.words] the build's tagged words for this text
 * @param {number} [p.stage] the item's stage (picks the size)
 * @param {'auto'|'xl'|'lg'|'md'} [p.size]
 * @param {boolean} [p.nonsense]
 * @param {{text?: string, state?: 'empty'|'wrong'|'right'}} [p.gap] what fills a ___ gap
 * @param {Array<{word: number|'all', g?: string, idx?: number[]}>} [p.glow]
 * @param {{word: number, span: number}|null} [p.lit]
 * @param {number[]} [p.gold]
 * @param {(i: number) => void} [p.onTap]
 * @param {(word: string) => boolean} [p.isKnown]
 * @param {boolean} [p.help] tap-for-help on (default true)
 * @param {boolean} [p.still] render plain spans (a printed word inside a choice button: no tap help)
 */
export function ReadingText({
  text: textProp, words, stage, size = 'auto', nonsense = false, gap, glow, lit, gold, onTap, isKnown, help = true,
  disabled = false, still = false, class: cls = '',
}) {
  // text is the item's `text`; with only `words` it is rebuilt from them (punctuation then is lost, so pass both)
  const text = textProp ?? (words ?? []).map((w) => w.word).join(' ');
  const Root = still ? 'span' : 'p';
  const Word = still ? 'span' : 'button';
  const toks = useMemo(() => tokenize(text), [text]);
  const infos = useMemo(() => wordInfos(text, words), [text, words]);
  const [helpLit, setHelpLit] = useState(null);
  const [helpGold, setHelpGold] = useState(-1);
  const taps = useRef(new Map());
  const run = useRef(0);

  useEffect(() => () => {
    run.current++;
    hush();
  }, []);

  async function tap(wi) {
    onTap?.(wi);
    if (!help || disabled) return;
    const info = infos[wi];
    const n = taps.current.get(wi) ?? 0;
    taps.current.set(wi, n + 1);
    const id = ++run.current;
    const alive = () => run.current === id;
    setHelpLit(null);
    setHelpGold(-1);
    const known = !!isKnown?.(info.text);
    if (info.via === 'heart' || info.via === 'name') {
      setHelpGold(wi);
      await sayWord(info.text, info.spans, { alive });
    } else if (known && n === 0) {
      say(KNOWN_LINE);
      return;
    } else if (n === (known ? 1 : 0)) {
      await soundOut(info.text, info.spans, { alive, onLight: (k) => setHelpLit(k === null ? null : { word: wi, span: k }) });
    } else {
      setHelpGold(wi);
      await sayWord(info.text, info.spans, {
        nonsense, alive, onLight: (k) => setHelpLit(k === null ? null : { word: wi, span: k }),
      });
    }
    if (alive()) {
      setHelpLit(null);
      setHelpGold(-1);
    }
  }

  const sizeCls = size === 'auto' ? readSize(infos, stage) : size;
  const multi = infos.length > 3 || text.length > 24;
  const shownLit = helpLit ?? lit ?? null;
  const goldSet = new Set(gold ?? []);
  if (helpGold >= 0) goldSet.add(helpGold);

  const glowFor = (wi) => {
    const letters = new Set();
    for (const gl of glow ?? []) {
      if (gl.word !== 'all' && gl.word !== wi) continue;
      if (gl.idx) gl.idx.forEach((i) => letters.add(i));
      if (gl.g) infos[wi].spans.filter((s) => s.g === gl.g).forEach((s) => s.idx.forEach((i) => letters.add(i)));
    }
    return letters;
  };

  return (
    <Root class={`reading-text reading-${sizeCls} ${multi ? "reading-multi" : ""} ${cls}`} dir="ltr" lang="en">
      {toks.map((t, k) => {
        const sep = k < toks.length - 1 ? ' ' : '';
        if (t.gap) {
          const st = gap?.state ?? 'empty';
          return (
            <Fragment key={k}>
              {t.pre}
              <span class={`reading-gap is-${st}`} aria-label={gap?.text ? undefined : 'gap'}>{gap?.text || ' '}</span>
              {t.post}{sep}
            </Fragment>
          );
        }
        if (t.wi < 0) return <Fragment key={k}>{t.pre}{sep}</Fragment>;
        const info = infos[t.wi];
        const glowing = glowFor(t.wi);
        const litSpan = shownLit && shownLit.word === t.wi ? info.spans[shownLit.span] : null;
        const litIdx = new Set(litSpan?.idx ?? []);
        return (
          <Fragment key={k}>
            <span class="reading-tok">{t.pre}
            <Word
              type={still ? undefined : 'button'}
              class={`reading-word ${goldSet.has(t.wi) ? 'is-gold' : ''} ${litSpan ? 'is-sounding' : ''}`}
              style={{ '--i': t.wi }}
              disabled={still ? undefined : disabled}
              onClick={still ? undefined : () => tap(t.wi)}
            >
              {[...t.word].map((ch, i) => (
                <span key={i} class={`reading-l ${glowing.has(i) ? 'is-glow' : ''} ${litIdx.has(i) ? 'is-lit' : ''}`}>{ch}</span>
              ))}
            </Word>
            {t.post}</span>{sep}
          </Fragment>
        );
      })}
    </Root>
  );
}
