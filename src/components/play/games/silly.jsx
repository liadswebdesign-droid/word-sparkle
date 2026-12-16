// Silly Sentence Swap's screen. Two roles, each from the side of r.me: the builder takes one part from each of three racks
// and watches the picture and the sentence grow; the reader reads the sentence and taps its picture out of three. Then the
// scene plays big. Rules: src/play/silly.js. Contract: ../views.js. The pictures: ../SillyScene.jsx.
import { useEffect, useRef, useState } from 'preact/hooks';
import { builderOf, isSentence, KINDS, partsIn, partsOf, sentenceOf } from '../../../play/silly.js';
import { LINES } from '../../../play/lines.js';
import { play } from '../../../lib/sfx.js';
import { SceneBg } from '../../scene/SceneBg.jsx';
import { PlayIcon } from '../parts.jsx';
import { SillyScene } from '../SillyScene.jsx';

export const id = 'silly';
export const tint = 'var(--c-petal-200)';
export const ownCard = true;
export const showMs = 4200;
export const cheerMs = 3600;
export const watchMs = (state) => (state.last.type === 'read' ? 900 : 0);

const L = LINES.silly;
const GAG_MS = 1300; // a picture that is not it does its small silly thing

export const turn = ({ state }) => ({ line: state.book ? L.read : L.build });
export const reply = () => L.thanks;
export function hints({ state, data, step }) {
  if (!state.book) return { line: step === 1 ? L.hintBuild : L.hintParts };
  return step === 1 ? { line: L.hintRead, say: [L.hintRead, sentenceOf(state.book, data)] } : { line: L.hintPic };
}

export default function View({ r }) {
  const { state, data, me, phase } = r;
  const key = state.made.length;
  if (phase === 'cheer' || phase === 'show') {
    const { pics, pic, words } = state.last;
    return <Show key={`w${key}`} book={pics[pic]} text={words[0]} r={r} />;
  }
  if (phase === 'watch') return <Read key={`r${key - 1}`} r={r} text={state.last.words[0]} pics={state.last.pics} chosen={state.last.pic} />;
  if (state.book) return <Read key={`r${key}`} r={r} text={sentenceOf(state.book, data)} pics={state.book.pics} />;
  return builderOf(state) === me ? <Build key={`b${key}`} r={r} /> : <Wait key={`t${key}`} />;
}

/** The sentence, big; every word can be tapped to hear it. */
function Sentence({ text, r, gold }) {
  const [heard, setHeard] = useState(-1);
  return (
    <p class={`ss-text ${gold ? 'is-gold' : ''}`}>
      {text.split(' ').map((w, i) => (
        <button key={i} type="button" class={`ss-word ${heard === i ? 'is-heard' : ''}`} onClick={() => { setHeard(i); r.say(w.replace('.', '')); }}>{w}</button>
      ))}
    </p>
  );
}

function Read({ r, text, pics, chosen = null }) {
  const { state, data, mine, hint } = r;
  const [gag, setGag] = useState({ pic: -1, n: 0 });
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const tap = (i) => {
    if (!mine) return;
    if (isSentence(state, i)) return void r.send({ type: 'read', pic: i });
    play('oops');
    clearTimeout(timer.current);
    setGag({ pic: i, n: gag.n + 1 });
    timer.current = setTimeout(() => setGag((g) => ({ ...g, pic: -1 })), GAG_MS);
  };
  return (
    <div class="ss is-reading">
      <Sentence text={text} r={r} gold={mine && hint.step > 0} />
      <ul class={`ss-pics ${mine ? '' : 'is-resting'}`} role="list" aria-label="Which picture is it?">
        {pics.map((p, i) => (
          <li key={i} style={{ '--i': i }}>
            <button type="button" class={`ss-pic ${i === chosen ? 'is-chosen' : ''} ${mine && hint.step === 2 && i === hint.of.pic ? 'is-hinted' : ''}`} aria-label={`picture ${i + 1}`} aria-disabled={!mine} onClick={() => tap(i)}>
              <SillyScene {...partsIn(p, data)} play={gag.pic === i ? 'once' : undefined} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Build({ r }) {
  const { state, data, mine, hint } = r;
  const { racks } = state;
  // a rack with one part has nothing to choose: it is there already
  const [took, setTook] = useState(() => Object.fromEntries(KINDS.map((k) => [k, racks[k].length === 1 ? 0 : null])));
  const part = (k) => (took[k] === null ? null : partsOf(data)[k].get(racks[k][took[k]]));
  const full = KINDS.every((k) => took[k] !== null);
  const take = (k, i) => {
    if (!mine) return;
    const now = { ...took, [k]: i };
    setTook(now);
    play('pop');
    const ids = Object.fromEntries(KINDS.map((j) => [j, now[j] === null ? null : racks[j][now[j]]]));
    if (KINDS.every((j) => ids[j])) r.say(sentenceOf(ids, data)); // all there: she hears what she made
    else r.say(partsOf(data)[k].get(ids[k]).text);
  };
  return (
    <div class="ss is-building">
      <div class="ss-make">
        <SillyScene who={part('who')} did={part('did')} where={part('where')} play={full ? 'loop' : undefined} />
        <div class="ss-line" role="group" aria-label="Your sentence">
          <p class="ss-grow">{KINDS.map((k) => (part(k) ? <span key={k} class="ss-part">{part(k).text}{k === 'where' && full ? '.' : ''}</span> : <i key={k} class={`ss-gap is-${k}`} />))}</p>
          <button type="button" class={`play-done ${full && mine ? 'is-ready' : ''}`} aria-label="Done" aria-disabled={!(full && mine)} onClick={() => full && mine && r.send({ type: 'build', ...took })}><PlayIcon name="check" size={42} /></button>
        </div>
      </div>
      <div class="ss-racks">
        {KINDS.map((k) => (
          <ul key={k} class={`ss-rack is-${k} ${mine && hint.step === 1 && took[k] === null ? 'is-called' : ''}`} role="list" aria-label={k}>
            {racks[k].map((x, i) => (
              <li key={x}><button type="button" class={`ss-tile ${took[k] === i ? 'is-picked' : ''} ${mine && hint.step === 2 && hint.of[k] === i && took[k] === null ? 'is-hinted' : ''}`} aria-pressed={took[k] === i} onClick={() => take(k, i)}>{partsOf(data)[k].get(x).text}</button></li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  );
}

/** The friend is making a sentence: an empty page. */
const Wait = () => (
  <div class="ss is-waiting">
    <SillyScene />
    <p class="ss-text">{KINDS.map((k) => <i key={k} class={`ss-gap is-${k}`} />)}</p>
  </div>
);

function Show({ book, text, r }) {
  return (
    <div class="ss is-showing">
      <SillyScene {...partsIn(book, r.data)} play="loop" />
      <button type="button" class="ss-caption" onClick={() => r.say(text)}>{text}</button>
    </div>
  );
}

/** The little book of the round: four pages, each says its sentence. */
export function Party({ state, r }) {
  const [heard, setHeard] = useState(-1);
  return (
    <ul class="ss-book" role="list" aria-label="Our silly book">
      {state.made.map((m, i) => (
        <li key={i} style={{ '--i': i }}>
          <button type="button" class={`ss-leaf ${heard === i ? 'is-heard' : ''}`} aria-label={m.w} onClick={() => { setHeard(i); r.say(m.w); }}>
            <SillyScene key={heard === i ? 'on' : 'off'} {...partsIn(m, r.data)} play={heard === i ? 'loop' : undefined} />
          </button>
        </li>
      ))}
    </ul>
  );
}

export const Backdrop = () => <SceneBg scene="stage" badge={false} />;

export function Art() {
  const line = { stroke: 'var(--c-line)', 'stroke-width': 4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };
  return (
    <svg viewBox="0 0 200 190" aria-hidden="true" focusable="false">
      <path d="M10 42q45-18 90 0 45-18 90 0v126q-45-16-90 0-45-16-90 0z" fill="var(--c-wand)" {...line} />
      <path d="M18 32q42-16 82 2v126q-40-16-82-2z" fill="var(--c-cream)" {...line} /><path d="M182 32q-42-16-82 2v126q40-16 82-2z" fill="var(--c-cream)" {...line} />
      {/* a frog in a tub, dancing */}
      <path d="M30 108h58l-5 26q-2 8-10 8H45q-8 0-10-8z" fill="var(--c-sky-300)" {...line} />
      <path d="M38 108c-2-16 8-28 21-28s23 12 21 28z" fill="var(--c-mint-300)" {...line} />
      <circle cx="49" cy="78" r="8" fill="var(--c-cloud)" {...line} stroke-width="3.500" /><circle cx="69" cy="78" r="8" fill="var(--c-cloud)" {...line} stroke-width="3.500" /><circle cx="50" cy="79" r="2.500" fill="var(--c-line)" /><circle cx="68" cy="79" r="2.500" fill="var(--c-line)" />
      <path d="M52 96q7 6 14 0" fill="none" {...line} stroke-width="3" /><circle cx="34" cy="66" r="5" fill="var(--c-cloud)" {...line} stroke-width="2.500" /><circle cx="84" cy="60" r="6" fill="var(--c-cloud)" {...line} stroke-width="2.500" />
      {[64, 92, 120].map((y, i) => <path key={y} d={`M118 ${y}q6-9 12 0t12 0 12 0${i === 2 ? '' : ' 12 0'}`} fill="none" stroke="var(--c-lilac-300)" stroke-width="6" stroke-linecap="round" />)}
    </svg>
  );
}
