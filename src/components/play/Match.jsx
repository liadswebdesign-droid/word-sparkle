// One round of a word game, from the deal to the party (PLAN T5.4). This is everything the games share: whose turn it is,
// the friend's calm beat, speech, the hint button, the closing party. The game's own screen sits in the middle
// (components/play/games/, contract in views.js); its rules are in src/play/.
//
// Kid-safety rules that live here: no clock anywhere; a try that does not work gets a soft sound and the narrator's short
// note, and the Unicorn says nothing about it; the party is the same whoever has more points and names no winner.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { AvatarImg } from '../AvatarImg.jsx';
import { RoundButton } from '../RoundButton.jsx';
import { Twinkle } from '../Icon.jsx';
import { Thinking } from '../phone/PhoneIcons.jsx';
import { SpeakerIcon } from '../../games/GameFrame.jsx';
import { hush, preloadVoice, say, sayAndWait, unlockAudio } from '../../lib/audio.js';
import { play } from '../../lib/sfx.js';
import { createMatch } from '../../play/match.js';
import { LINES } from '../../play/lines.js';
import { PlayIcon } from './parts.jsx';

const BASE = import.meta.env.BASE_URL;
const BEAT_MS = 1200; // the friend thinks
const SHOW_MS = 1900; // its word stays big at least this long
const NOTE_MS = 4200;
const ME = 0;
const THEM = 1;
const CHEERS = ['burst', 'confetti', 'wave', 'pop'];

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
/** Says it and waits for the end, but never long: a device without a voice must not hold up the game. */
const hear = (text, opts) => Promise.race([sayAndWait(text, opts), pause(1500 + 90 * text.length)]);
const sayLine = (line) => say(line.text, { speaker: line.speaker });

export function Match({ game, view, stage, data, seen, recipe, friend, onParty, onAgain, onBack }) {
  const m = useMemo(() => {
    const made = createMatch(game, { seed: `${Date.now()}:${Math.random()}`, data, seen, seats: [{ stage }, { stage, bot: true }] });
    made.start();
    return made;
  }, []);
  const [phase, setPhaseState] = useState('mine'); // mine | cheer | think | show | party
  const phaseNow = useRef('mine');
  const setPhase = (p) => { phaseNow.current = p; setPhaseState(p); };
  const [line, setLine] = useState(LINES.start[game.id]); // the Unicorn's bubble
  const [card, setCard] = useState(null); // the friend's word, big
  const [note, setNote] = useState(null);
  const [hint, setHint] = useState({ step: 0, tick: 0, of: null });
  const [paid, setPaid] = useState(0);
  const [, redraw] = useState(0);
  const alive = useRef(true);
  const turns = useRef(0);

  const speak = (l) => { setLine(l); sayLine(l); };
  const move = (seat, mv) => {
    const full = m.play(seat, mv);
    if (full) redraw((n) => n + 1);
    return full;
  };

  useEffect(() => {
    alive.current = true;
    const t = setTimeout(() => sayLine(LINES.start[game.id]), 1100); // after "Play with Unicorn" has been said
    preloadVoice([...LINES.praise, LINES.yourTurn, LINES.hintTiles, LINES.hintPlace, LINES.party[game.id]]);
    return () => { alive.current = false; clearTimeout(t); hush(); };
  }, []);

  useEffect(() => {
    if (!note) return undefined;
    const t = setTimeout(() => setNote(null), NOTE_MS);
    return () => clearTimeout(t);
  }, [note]);

  async function sayWords(words) {
    for (const w of words) {
      if (!alive.current) return;
      await hear(w, { rate: 0.8 });
    }
  }

  /** After any move: the party, her turn, or the friend's. `same`: it was her turn already (she took new tiles). */
  function next(same = false) {
    if (!alive.current) return undefined;
    if (m.over) return party();
    if (m.turn === THEM) return friendTurn();
    const quiet = game.ready?.(m.state, ME, m.ctx(ME)); // nothing she holds fits: new tiles, without a word about it
    if (quiet && move(ME, quiet) && m.turn !== ME) return next();
    setPhase('mine');
    if (!same) speak(LINES.yourTurn);
    return undefined;
  }

  async function friendTurn() {
    setPhase('think');
    setLine(null);
    await pause(BEAT_MS);
    if (!alive.current) return;
    move(THEM, m.think());
    const { words } = m.state.last;
    if (words.length) {
      setPhase('show');
      setCard(words[0]);
      play('pop');
      await Promise.all([sayWords(words), pause(SHOW_MS)]);
      if (!alive.current) return;
      setCard(null);
    }
    next();
  }

  function party() {
    setPhase('party');
    play('burst');
    speak(LINES.party[game.id]);
    setPaid(onParty(m.state));
  }

  /** Her move. The game's screen calls it once a try is finished; false = the rules refused it. */
  function send(mv) {
    if (phaseNow.current !== 'mine' || !move(ME, mv)) return false;
    setNote(null);
    setHint((h) => ({ step: 0, tick: h.tick, of: null }));
    const { words } = m.state.last;
    if (!words.length) {
      next(m.turn === ME);
      return true;
    }
    (async () => {
      setPhase('cheer');
      setLine(null);
      play(CHEERS[turns.current % CHEERS.length]);
      await sayWords(words);
      if (!alive.current) return;
      const praise = LINES.praise[turns.current++ % LINES.praise.length];
      setLine(praise);
      await hear(praise.text, { speaker: praise.speaker });
      next();
    })();
    return true;
  }

  function askHint() {
    if (phaseNow.current !== 'mine' || !game.hint) return;
    const of = hint.of ?? game.hint(m.state, ME, m.ctx(ME));
    if (!of) return;
    const step = Math.min(2, hint.step + 1);
    setHint({ step, tick: hint.tick + 1, of });
    setNote(null);
    play('tap');
    const l = step === 1 ? LINES.hintTiles : LINES.hintPlace;
    setLine(l);
    if (step === 1) sayLine(l);
    else hear(l.text, { speaker: l.speaker }).then(() => alive.current && phaseNow.current === 'mine' && of.w && say(of.w, { rate: 0.8 }));
  }

  function wrong(key) {
    play('oops');
    sayLine(LINES.note[key]);
    setNote({ text: LINES.note[key].text, key: Date.now() });
  }

  const { state } = m;
  const r = {
    state, data, me: ME, them: THEM, phase, mine: phase === 'mine', ctx: m.ctx(ME), hint, note,
    send, wrong, say: (w) => say(w, { rate: 0.8 }),
  };
  const { View, Backdrop, Badge, ownWords } = view;
  const isParty = phase === 'party';
  const hers = phase === 'mine' || phase === 'cheer';
  return (
    <div class={`play-root is-${phase}`} data-phase={phase} data-turn={isParty ? 'party' : hers ? 'me' : 'them'} onPointerDown={() => unlockAudio()}>
      {Backdrop && <Backdrop state={state} r={r} party={isParty} />}
      <RoundButton class="corner-tl" icon="back" label="Back" onClick={onBack} />

      <aside class={`play-side is-them ${!hers && !isParty ? 'is-active' : ''}`}>
        {(line || phase === 'think') && !isParty && (
          <button type="button" class="play-bubble" aria-label={line?.text ?? `${friend.name} is thinking`} onClick={() => line && sayLine(line)}>
            {line ? line.text : <Thinking size={64} />}
          </button>
        )}
        <div class="play-figure">
          <img src={`${BASE}${friend.art}`} alt={friend.name} width="300" height="403" draggable={false} />
        </div>
        {!isParty && (
          <div class="play-helps">
            {game.hint && (
              <RoundButton class={`play-hint ${phase === 'mine' ? '' : 'is-off'}`} label="Hint" onClick={askHint}><PlayIcon name="bulb" size={38} /></RoundButton>
            )}
            <RoundButton class={line ? '' : 'is-off'} label="Hear it again" onClick={() => line && sayLine(line)}><SpeakerIcon /></RoundButton>
          </div>
        )}
        {Badge && !isParty && <Badge state={state} seat={THEM} me={ME} />}
      </aside>

      <section class="play-mid" aria-label={game.title}>
        {isParty
          ? <Party line={LINES.party[game.id]} made={ownWords ? [] : state.made} paid={paid} onAgain={onAgain} onBack={onBack} />
          : <View r={r} />}
        {card && (
          <div class="play-card" role="status">
            <button type="button" class="play-card-word" onClick={() => say(card, { rate: 0.8 })}>{card}</button>
          </div>
        )}
      </section>

      <aside class={`play-side is-me ${hers ? 'is-active' : ''}`}>
        {Badge && !isParty && <Badge state={state} seat={ME} me={ME} />}
        <div class="play-figure">
          <AvatarImg recipe={recipe} expr={isParty || phase === 'cheer' ? 'giggle' : 'happy'} size={300} blink title="you" />
        </div>
      </aside>
      {isParty && <Shower />}
    </div>
  );
}

/** The end of every round, the same for every round: what the two of them made, and two big buttons. */
function Party({ line, made, paid, onAgain, onBack }) {
  const [heard, setHeard] = useState(null);
  const words = [...new Set(made.map((x) => x.w))];
  const tap = (w) => {
    setHeard(w);
    say(w, { rate: 0.8 });
  };
  return (
    <div class={`play-party ${words.length ? '' : 'is-open'}`}>
      <div class="play-head">
        <button type="button" class="play-ribbon" onClick={() => sayLine(line)}>{line.text}</button>
        {paid > 0 && <span class="play-paid" role="img" aria-label={`${paid} sparkle`}><Twinkle size={40} /><b>+{paid}</b></span>}
      </div>
      {words.length > 0 && (
        <ul class={`play-words ${words.length > 14 ? 'is-many' : ''}`} role="list">
          {words.map((w, i) => (
            <li key={w}><button type="button" class={`play-word ${heard === w ? 'is-heard' : ''}`} style={{ '--i': i }} onClick={() => tap(w)}>{w}</button></li>
          ))}
        </ul>
      )}
      <div class="play-choices">
        <button type="button" class="big-btn" onClick={onAgain}>{LINES.again.text}</button>
        <button type="button" class="play-second" onClick={onBack}>{LINES.back.text}</button>
      </div>
    </div>
  );
}

const Shower = () => (
  <div class="play-shower" aria-hidden="true">
    {Array.from({ length: 16 }, (_, i) => (
      <span key={i} style={{ '--x': `${(i * 37 + 9) % 100}%`, '--d': `${(i * 53) % 900}ms`, '--s': 0.6 + ((i * 7) % 5) / 8 }}><Twinkle size={40} /></span>
    ))}
  </div>
);
