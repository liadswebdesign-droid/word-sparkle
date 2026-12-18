// Her word in big letter slots, one group a word. What it draws comes from useTyping(); the answer itself is only ever in
// the page while hint 3 shows it.
//   article   the part that is given ("a" in "a glove")
//   also      another spelling of the same sound, shown next to hers when she is right (hear-pick)
import { shownLetter } from './typing.js';
import '../../styles/typing.css';

export function TypeSlots({ f, t, article, also }) {
  const { s } = t;
  const done = f.phase === 'celebrate' || f.phase === 'done';
  const n = t.model ? s.goal.length : s.slots.length;
  const next = t.model || f.phase !== 'play' ? -1 : s.slots.indexOf('');
  const slot = (i) => {
    const ch = t.model ? s.goal[i] : s.slots[i] ? shownLetter(s, i) : '';
    const state = done ? 'is-gold' : t.model ? 'is-model' : t.lit?.includes(i) ? 'is-lit' : s.kept[i] && ch ? 'is-kept' : i === next ? 'is-next' : '';
    return (
      <span key={i} class={`typing-slot ${ch ? 'is-filled' : ''} ${state}`}>
        {ch && <b key={ch}>{ch}</b>}
        {t.lifted?.[i] && <i aria-hidden="true">{t.lifted[i]}</i>}
      </span>
    );
  };
  let at = 0;
  const growing = s.grow && !t.model; // one group, with a cursor after her letters
  const groups = growing ? [n] : t.groups;
  return (
    <div key={t.nudge} class={`typing-line game-panel ${f.phase === 'oops' ? 'is-muddled' : ''} ${t.nudge ? 'is-nudged' : ''}`}>
      {article && <span class="typing-article">{article}</span>}
      <div ref={t.slotsRef} class="typing-words" dir="ltr" lang="en">
        {groups.map((len, g) => {
          const from = at;
          at += len;
          return <span key={g} class="typing-word">{Array.from({ length: len }, (_, i) => slot(from + i))}{growing && f.phase === 'play' && <span class="typing-cursor" />}</span>;
        })}
      </div>
      {done && also && <span class="typing-also"><small>also</small>{also}</span>}
    </div>
  );
}

export const CARDS_LINE = 'Read the cards. One of them is the answer!';

/** Hint 2 of riddle and hink-pink: the choices as cards to read. They are no buttons: she still types. */
export function ReadCards({ choices }) {
  return (
    <ul class="typing-cards" role="list" aria-label="Read these">
      {choices.map((c) => <li key={c} class="typing-card reading-text">{c}</li>)}
    </ul>
  );
}
