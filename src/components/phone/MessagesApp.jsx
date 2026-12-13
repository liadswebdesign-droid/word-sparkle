// Messages: the thread list, then one friend's chat (STYLE.md 5.4). One speaker per bubble (Elephant & Piggie style);
// her answer is 2-3 big preset buttons, never a keyboard. A right answer gets a cheerful reaction from the friend
// (narrated, varied); a wrong one a short silly "hmm?" and the same buttons again, never a mark against her.
import { useEffect, useRef, useState } from 'preact/hooks';
import { say } from '../../lib/audio.js';
import { CHARACTERS, markRead, replyTo } from '../../lib/messages.js';
import { Twinkle } from '../Icon.jsx';
import { ReadingText } from '../reading/ReadingText.jsx';
import { Face } from './Face.jsx';
import { Speaker, Thinking } from './PhoneIcons.jsx';

const CHEERS = ['Yay! You did it!', 'Woohoo! Just right!', 'Sparkly! You got it!', 'Hooray! Perfect!'];
const HMM = 'Hmm? Try again!';

// Content lists the right answer first; show the buttons in a fixed but scrambled order (per message) so it is
// never "always the top one".
const hash = (str) => [...str].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) | 0, 7);
export const shuffled = (id, choices) => [...choices].sort((a, b) => hash(id + a) - hash(id + b));

/** The senders, newest delivery first, with each one's unread count. */
export function threadsOf(msgs) {
  const by = new Map();
  msgs.forEach((m, i) => {
    const t = by.get(m.from) || { from: m.from, unread: 0, last: -1 };
    if (!m.read) t.unread++;
    t.last = i;
    by.set(m.from, t);
  });
  return [...by.values()].sort((a, b) => b.last - a.last);
}

export function ThreadList({ msgs, onOpen }) {
  const threads = threadsOf(msgs);
  if (!threads.length) {
    return (
      <div class="phone-empty">
        <Face from="unicorn" size={96} />
        <p class="phone-empty-line">Nothing new right now.</p>
        <button type="button" class="speak-btn" aria-label="Hear it" onClick={() => say('Nothing new right now. Check back soon!')}>
          <Speaker />
        </button>
      </div>
    );
  }
  return (
    <ul class="thread-list">
      {threads.map((t) => (
        <li key={t.from}>
          <button type="button" class="thread-row" onClick={() => { say(CHARACTERS[t.from]?.name); onOpen(t.from); }}>
            <Face from={t.from} size={72} />
            <span class="thread-name">{CHARACTERS[t.from]?.name}</span>
            {t.unread > 0 && <span class="count-badge" aria-label={`${t.unread} new`}>{t.unread}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

function FriendBubble({ m, onSpeak, onTap }) {
  if (m.narrated) {
    // Above her stage: never shown as reading. A big speaker plays it to her instead.
    return (
      <button type="button" class="bubble friend narrated" aria-label="Hear the message" onClick={onSpeak}>
        <Speaker size={36} />
        <span class="wave" aria-hidden="true"><i /><i /><i /><i /></span>
      </button>
    );
  }
  return (
    <div class="bubble friend">
      <span class="bubble-text">
        <ReadingText text={m.text} words={m.words} stage={m.stage} onTap={onTap} />
      </span>
      <button type="button" class="speak-btn" aria-label="Hear it" onClick={onSpeak}><Speaker /></button>
    </div>
  );
}

export function Chat({ profileId, from, msgs, learner, onChange, onActor }) {
  const [cheer, setCheer] = useState({}); // id -> reward, for the reaction bubble after a right answer (this visit)
  const [oops, setOops] = useState(null); // {id, choice, n}
  const tries = useRef({}); // id -> wrong tries, so firstTry is honest
  const endRef = useRef(null);
  const cheerN = useRef(0);
  const tapped = useRef({}); // id -> Set of word indexes she tapped for help

  // Show the thread up to and including the first unanswered reply-able message; the rest wait their turn.
  const mine = msgs.filter((m) => m.from === from);
  const stop = mine.findIndex((m) => m.reply && !m.narrated && !m.replied);
  const visible = stop === -1 ? mine : mine.slice(0, stop + 1);
  const pending = stop === -1 ? null : mine[stop];

  useEffect(() => {
    let changed = false;
    for (const m of visible) if (!m.read) { markRead(profileId, m.id); changed = true; }
    if (changed) onChange();
  }, [from, visible.length]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [visible.length, pending?.replied, oops, Object.keys(cheer).length]);
  useEffect(() => onActor(null), [from]);

  const choose = (choice) => {
    say(choice);
    const m = pending;
    const res = replyTo(profileId, m, choice, {
      firstTry: !tries.current[m.id], learner,
      tappedWords: tapped.current[m.id]?.size || 0, totalWords: m.words?.length || 0,
    });
    if (res.correct) {
      setOops(null);
      setCheer((c) => ({ ...c, [m.id]: res.reward }));
      onActor('yay');
      const line = CHEERS[cheerN.current++ % CHEERS.length];
      setTimeout(() => say(line), 450);
      onChange();
    } else {
      tries.current[m.id] = (tries.current[m.id] || 0) + 1;
      setOops({ id: m.id, choice, n: (oops?.n || 0) + 1 });
      onActor('oops');
      setTimeout(() => say(HMM), 450);
      setTimeout(() => setOops((o) => (o && o.choice === choice ? null : o)), 1400);
    }
  };

  return (
    <>
      <div class="chat-body">
        {visible.map((m) => (
          <div key={m.id} class="chat-turn">
            <div class="bubble-row">
              <Face from={m.from} size={56} />
              <FriendBubble
                m={m}
                onSpeak={() => say(m.text)}
                onTap={(wi) => { (tapped.current[m.id] ||= new Set()).add(wi); }}
              />
            </div>
            {m.replied && (
              <div class="bubble-row is-me">
                <div class="bubble me"><span class="bubble-text">{m.replied}</span></div>
              </div>
            )}
            {m.id in cheer && (
              <div class="bubble-row">
                <Face from={m.from} size={56} />
                <button type="button" class="bubble friend cheer" aria-label="Hear it" onClick={() => say(CHEERS[0])}>
                  <Twinkle size={34} /><Twinkle size={34} /><Twinkle size={34} />
                  {cheer[m.id] > 0 && <span class="reward-chip">+{cheer[m.id]}<Twinkle size={26} /></span>}
                </button>
              </div>
            )}
          </div>
        ))}
        {oops && (
          <div class="bubble-row" key={oops.n}>
            <Face from={from} size={56} />
            <div class="bubble friend hmm"><Thinking /></div>
          </div>
        )}
        <div ref={endRef} />
      </div>
      {pending && (
        <div class="reply-tray" role="group" aria-label="Pick your answer">
          {shuffled(pending.id, pending.reply.choices).map((c) => (
            <button key={c} type="button" class={`reply-btn ${oops?.choice === c ? 'is-oops' : ''}`} onClick={() => choose(c)}>
              {c}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
