// The live-play bits of her room (PLAN T5.2), all driven by lib/family.js:
//   <SisterFace recipe size lit />   a sister's round face (her own avatar, the head in a circle)
//   <SisterBadges fam />             top of the room: each sister who is home, lit; a tap asks "visit?" (door button).
//                                    A sister visiting her shows here too, with a wave-bye button.
//   <Doorbell fam />                 the host: her sister knocks. Ding-dong, her face, "Come in" or "Not now".
//   <Knocking fam />                 the guest: a calm "knock, knock" while she waits, and a calm "maybe later" after.
// Nothing here shows a clock, a count or anything of the sister's progress (BP-E, rule 7). Pictures first; every line
// is also said out loud (lib/audio.js say: a recorded clip when there is one, else the device voice).
import { useEffect, useRef, useState } from 'preact/hooks';
import { AvatarImg } from '../AvatarImg.jsx';
import { Icon } from '../Icon.jsx';
import { family } from '../../lib/family.js';
import { say } from '../../lib/audio.js';
import { play } from '../../lib/sfx.js';
import '../../styles/family.css';

export function SisterFace({ recipe, size = 72, lit = true, label }) {
  return (
    <span class={`sister-face ${lit ? 'is-lit' : ''}`} style={{ '--face': `${size}px` }} role={label ? 'img' : undefined} aria-label={label}>
      {recipe && <AvatarImg recipe={recipe} size={Math.round(size * 2.1)} thumb title="" />}
    </span>
  );
}

const nickOf = (fam, kidId) => fam.sisters.find((x) => x.kidId === kidId)?.nick || 'Your sister';
const recipeOf = (fam, kidId) => fam.sisters.find((x) => x.kidId === kidId)?.recipe || fam.guests[kidId]?.recipe || null;

export function SisterBadges({ fam }) {
  const [ask, setAsk] = useState(null); // the sister whose "visit?" card is open
  if (!fam.on || !fam.ready) return null;
  const guests = Object.keys(fam.guests);
  const homeNow = fam.sisters.filter((x) => x.home && !guests.includes(x.kidId));
  if (!homeNow.length && !guests.length) return null;
  const busy = !!fam.out;
  return (
    <div class="sister-badges">
      {guests.map((g) => (
        <span key={g} class="sister-badge is-guest">
          <SisterFace recipe={recipeOf(fam, g)} size={64} label={`${nickOf(fam, g)} is here`} />
          <button type="button" class="round-btn sister-bye" aria-label={`Bye, ${nickOf(fam, g)}`}
            onClick={() => { say('Bye!'); family.seeOut(g); }}>
            <Icon name="hand" />
          </button>
        </span>
      ))}
      {homeNow.map((x) => (
        <span key={x.kidId} class="sister-badge">
          <button type="button" class="sister-face-btn" aria-label={`${x.nick} is home`} disabled={busy}
            onClick={() => { setAsk(ask === x.kidId ? null : x.kidId); say(`${x.nick} is home!`); }}>
            <SisterFace recipe={x.recipe} size={64} />
          </button>
          {ask === x.kidId && !busy && (
            <button type="button" class="sister-visit" aria-label={`Visit ${x.nick}`}
              onClick={() => { setAsk(null); say('Knock, knock!'); family.knock(x.kidId); }}>
              <Icon name="door" size={40} />
              <span>Visit</span>
            </button>
          )}
        </span>
      ))}
    </div>
  );
}

export function Doorbell({ fam }) {
  const who = fam.on ? fam.door[0] : null;
  const rang = useRef(null);
  useEffect(() => {
    if (!who || rang.current === who) return;
    rang.current = who;
    play('doorbell');
    const t = setTimeout(() => say(`${nickOf(fam, who)} is at the door!`), 700);
    return () => clearTimeout(t);
  }, [who]);
  useEffect(() => { if (!who) rang.current = null; }, [who]);
  if (!who) return null;
  const nick = nickOf(fam, who);
  return (
    <div class="family-scrim">
      <div class="family-card doorbell" role="dialog" aria-label={`${nick} is at the door`}>
        <div class="doorbell-door" aria-hidden="true"><Icon name="door" size={64} /></div>
        <SisterFace recipe={recipeOf(fam, who)} size={150} />
        <p class="family-line">{nick}</p>
        <div class="family-actions">
          <button type="button" class="family-btn is-no" aria-label="Not now" onClick={() => { say('Maybe later!'); family.answer(who, 'no'); }}>
            <Icon name="hand" size={44} /><span>Not now</span>
          </button>
          <button type="button" class="family-btn is-yes" aria-label="Come in" onClick={() => { say('Come in!'); family.answer(who, 'in'); }}>
            <Icon name="door" size={44} /><span>Come in</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function Knocking({ fam }) {
  const out = fam.on ? fam.out : null;
  useEffect(() => {
    if (out?.phase !== 'no' && out?.phase !== 'later') return undefined;
    say("Maybe later! Let's play.");
    const t = setTimeout(() => family.clearOut(), 2600); // the calm note goes by itself; nothing counts down
    return () => clearTimeout(t);
  }, [out?.phase]);
  if (!out || out.phase === 'in') return null;
  const nick = nickOf(fam, out.host);
  const waiting = out.phase === 'waiting';
  return (
    <div class="family-scrim">
      <div class={`family-card knocking ${waiting ? 'is-waiting' : 'is-later'}`} role="status" aria-label={waiting ? `Knocking at ${nick}'s door` : 'Maybe later'}>
        <div class="knock-row" aria-hidden="true">
          <span class="doorbell-door"><Icon name="door" size={64} /></span>
          {waiting && <span class="knock-dots"><i /><i /><i /></span>}
        </div>
        <SisterFace recipe={recipeOf(fam, out.host)} size={120} lit={waiting} />
        <p class="family-line">{waiting ? 'Knock, knock!' : 'Maybe later!'}</p>
        <div class="family-actions">
          {waiting ? (
            <button type="button" class="family-btn is-no" aria-label="Stay home" onClick={() => family.cancelKnock()}>
              <Icon name="house" size={44} /><span>Stay home</span>
            </button>
          ) : (
            <button type="button" class="family-btn is-yes" aria-label="OK" onClick={() => family.clearOut()}>
              <Icon name="check" size={44} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
