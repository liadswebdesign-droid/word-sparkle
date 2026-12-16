// One round of a word game, from the deal to the party (PLAN T5.4). This is everything the games share: whose turn it is,
// the friend's calm beat, speech, the hint button, the closing party. The game's own screen sits in the middle
// (components/play/games/, contract in views.js); its rules are in src/play/.
//
// Her sister on the other tablet (T5.4d): `live` (lib/live-match.js) carries the moves and `sister` = { recipe, nick } stands
// where the Unicorn does. Her turn takes as long as it takes: nothing nudges, counts or tells of it. When she has to go, the
// Unicorn takes her seat at the next quiet moment and the round goes on from the same log.
//
// Kid-safety rules that live here: no clock anywhere; a try that does not work gets a soft sound and the narrator's short
// note, and the Unicorn says nothing about it; the party is the same whoever has more points and names no winner.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { AvatarImg } from '../AvatarImg.jsx';
import { RoundButton } from '../RoundButton.jsx';
import { Twinkle } from '../Icon.jsx';
import { Thinking } from '../phone/PhoneIcons.jsx';
import { SpeakerIcon } from '../../games/GameFrame.jsx';
import { hush, preloadVoice, sayAndWait, unlockAudio } from '../../lib/audio.js';
import { play } from '../../lib/sfx.js';
import { createMatch } from '../../play/match.js';
import { LINES, withSister } from '../../play/lines.js';
import { PlayIcon } from './parts.jsx';

const BASE = import.meta.env.BASE_URL;
const BEAT_MS = 1200; // the friend thinks
const SHOW_MS = 1900; // its word stays big at least this long
const NOTE_MS = 4200;
const CHEERS = ['burst', 'confetti', 'wave', 'pop'];

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
/** A line ({ text, speaker }), a letter sound ({ text, clip }) or a word or sentence of the game (a string, said slowly). */
const voiced = (x) => (typeof x === 'string' ? [x, { rate: 0.8 }] : [x.text, { speaker: x.speaker, clip: x.clip }]);
/** Says it and waits for the end, but never long: a device without a voice must not hold up the game. */
const hear = (x) => Promise.race([sayAndWait(...voiced(x)), pause(1500 + 90 * voiced(x)[0].length)]);

export function Match({ game, view, stage, data, seen, recipe, friend, live = null, sister = null, onParty, onAgain, onBack, offer = null }) {
  const ME = live?.seat ?? 0;
  const THEM = 1 - ME;
  const m = useMemo(() => {
    if (live) return live.m;
    const made = createMatch(game, { seed: `${Date.now()}:${Math.random()}`, data, seen, seats: [{ stage }, { stage, bot: true }] });
    made.start();
    return made;
  }, []);
  const [phase, setPhaseState] = useState(m.turn === THEM ? 'think' : 'mine'); // mine | cheer | think | watch | show | party
  const phaseNow = useRef(phase);
  const setPhase = (p) => { phaseNow.current = p; setPhaseState(p); };
  const start = live ? LINES.sister.start[game.id][ME] : LINES.start[game.id];
  const [line, setLine] = useState(start); // the Unicorn's bubble
  const again = useRef([start]); // what "Hear it again" says
  const [together, setTogether] = useState(!!live); // her sister sits there (else the Unicorn)
  const withHer = useRef(!!live);
  const [card, setCard] = useState(null); // the friend's word, big
  const [note, setNote] = useState(null);
  const [hint, setHint] = useState({ step: 0, tick: 0, of: null });
  const [paid, setPaid] = useState(0);
  const [, redraw] = useState(0);
  const alive = useRef(true);
  const memo = useRef({}); // what the game's screen wants its hints to know
  const turns = useRef(0);
  const praises = useRef(0);
  const talking = useRef(0);

  /** Says one thing after another. Whatever is said next, a word she taps too, ends it: two voices never meet. */
  const talk = async (...list) => {
    const id = ++talking.current;
    for (const x of list) {
      await hear(x);
      if (!alive.current || id !== talking.current) return false;
    }
    return true;
  };
  /** The Unicorn's bubble. say: what is heard (her line); repeat: what the speaker button says later. */
  const speak = (l, say = [l], repeat = say) => {
    const as = (x) => (withHer.current ? withSister(x) : x);
    setLine(as(l));
    again.current = (repeat.length ? repeat : [l]).map(as);
    return talk(...say.map(as));
  };
  const move = (seat, mv) => {
    const full = live && seat === ME ? live.play(mv) : m.play(seat, mv);
    if (full) redraw((n) => n + 1);
    return full;
  };

  useEffect(() => {
    alive.current = true;
    const t = setTimeout(begin, 1100); // after "Play with Unicorn" has been said
    const off = live?.onGone(() => phaseNow.current === 'mine' && !m.over && friendSits()); // any other moment: next() sees to it
    preloadVoice([...LINES.praise, LINES.yourTurn, LINES.hintTiles, LINES.hintPlace, LINES.party[game.id], ...Object.values(LINES[game.id] ?? {})]);
    return () => { alive.current = false; clearTimeout(t); off?.(); hush(); };
  }, []);

  const offered = !together && offer; // with her sister there, "Again" asks her
  const partySaid = useRef(null);
  useEffect(() => { // a sister came home: said once, after the party's own line, and not over a word she taps
    if (phase === 'party' && offered) partySaid.current.then((whole) => whole && talk(LINES.sister.here));
  }, [phase === 'party' && !!offered]);

  useEffect(() => {
    if (!note) return undefined;
    const t = setTimeout(() => setNote(null), NOTE_MS);
    return () => clearTimeout(t);
  }, [note]);

  /** The first turn. A friend who starts waits until it has said what the game is. */
  async function begin() {
    if (left()) return next();
    if (m.turn === THEM) {
      await speak(start);
      if (alive.current) friendTurn();
      return undefined;
    }
    const say = [start, ...(view.turn?.({ state: m.state, me: ME }).say ?? [])];
    if (!talking.current) speak(start, say); // she may have begun already
    return undefined;
  }

  /** Her sister had to go and nothing of hers waits to be shown. */
  const left = () => withHer.current && live.gone && !m.over;
  /** The Unicorn takes her seat. What she is in the middle of stays as it is, and so does what "Hear it again" says. */
  function friendSits() {
    live.friendSits();
    withHer.current = false;
    setTogether(false);
    return speak(LINES.sister.friend, undefined, again.current);
  }

  /** After any move: the party, her turn, or the friend's. `same`: it was her turn already (she took new tiles). */
  function next(same = false) {
    if (!alive.current) return undefined;
    if (m.over) return party();
    if (left()) return friendSits().then(() => next(same));
    if (m.turn === THEM) return friendTurn();
    const quiet = game.ready?.(m.state, ME, m.ctx(ME)); // nothing she holds fits: new tiles, without a word about it
    if (quiet && move(ME, quiet) && m.turn !== ME) return next();
    setPhase('mine');
    if (!same) {
      const { line: l = LINES.yourTurn, say, again: repeat } = view.turn?.({ state: m.state, me: ME }) ?? {};
      speak(l, say, repeat);
    }
    return undefined;
  }

  async function friendTurn() {
    setPhase('think');
    setLine(null);
    if (withHer.current) {
      const moved = await live.next();
      if (!alive.current) return undefined;
      if (!moved) return next(); // she is gone
      redraw((n) => n + 1);
      return showTheirs();
    }
    await pause(BEAT_MS);
    if (!alive.current) return undefined;
    move(THEM, m.think());
    return showTheirs();
  }

  /** The friend's move is in the state: watch it being made (if the game has something to see), then hear its word. */
  async function showTheirs() {
    const watch = view.watchMs?.(m.state) ?? 0;
    if (watch) {
      setPhase('watch');
      await pause(watch);
      if (!alive.current) return;
    }
    const { words } = m.state.last;
    if (words.length) {
      setPhase('show');
      if (!view.ownCard) setCard(words[0]);
      play(view.sound?.({ state: m.state }) ?? 'pop');
      await Promise.all([talk(...words), pause(view.showMs ?? SHOW_MS)]);
      if (!alive.current) return;
      setCard(null);
    }
    next();
  }

  function party() {
    setPhase('party');
    play('burst');
    partySaid.current = speak(LINES.party[game.id]);
    setPaid(onParty(m.state));
  }

  /** Her move. The game's screen calls it once a try is finished; false = the rules refused it. */
  function send(mv) {
    if (phaseNow.current !== 'mine' || !move(ME, mv)) return false;
    setNote(null);
    setHint((h) => ({ step: 0, tick: h.tick, of: null }));
    const { words } = m.state.last;
    if (!words.length) {
      const reply = m.turn === ME ? null : view.reply?.({ state: m.state });
      if (!reply) {
        next(m.turn === ME);
        return true;
      }
      setPhase('think');
      play('pop');
      speak(reply).then(() => alive.current && next());
      return true;
    }
    (async () => {
      setPhase('cheer');
      setLine(null);
      play(view.sound?.({ state: m.state }) ?? CHEERS[turns.current++ % CHEERS.length]);
      await Promise.all([talk(...words), pause(view.cheerMs ?? 0)]);
      if (!alive.current) return;
      if (view.praise?.({ state: m.state }) ?? true) await speak(LINES.praise[praises.current++ % LINES.praise.length]);
      if (alive.current) next();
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
    const own = view.hints?.({ state: m.state, data, of, step, memo: memo.current });
    if (own) speak(own.line, own.say);
    else if (step === 1) speak(LINES.hintTiles);
    else speak(LINES.hintPlace, [LINES.hintPlace, ...(of.w ? [of.w] : [])]);
  }

  function wrong(key) {
    play('oops');
    talk(LINES.note[key]);
    setNote({ text: LINES.note[key].text, key: Date.now() });
  }

  const { state } = m;
  const r = {
    state, data, me: ME, them: THEM, phase, mine: phase === 'mine', ctx: m.ctx(ME), hint, note,
    send, wrong, speak, memo: memo.current, say: (w) => { talk(w); },
  };
  const { View, Backdrop, Badge, ownWords, Party: Made } = view;
  const isParty = phase === 'party';
  const them = together ? sister.nick : friend.name;
  const hers = phase === 'mine' || phase === 'cheer';
  return (
    <div class={`play-root is-${phase}`} data-phase={phase} data-turn={isParty ? 'party' : hers ? 'me' : 'them'} onPointerDown={() => unlockAudio()}>
      {Backdrop && <Backdrop state={state} r={r} party={isParty} />}
      <RoundButton class="corner-tl" icon="back" label="Back" onClick={onBack} />

      <aside class={`play-side is-them ${!hers && !isParty ? 'is-active' : ''}`}>
        {(line || phase === 'think') && !isParty && (
          <button type="button" class="play-bubble" aria-label={line?.text ?? `${them} is thinking`} onClick={() => line && talk(...again.current)}>
            {line ? line.text : <Thinking size={64} />}
          </button>
        )}
        <div class="play-figure">
          {together
            ? <AvatarImg key="sister" recipe={sister.recipe} expr={isParty || phase === 'show' ? 'giggle' : 'happy'} size={300} blink title={sister.nick} />
            : <img key="friend" src={`${BASE}${friend.art}`} alt={friend.name} width="300" height="403" draggable={false} />}
        </div>
        {!isParty && (
          <div class="play-helps">
            {game.hint && (
              <RoundButton class={`play-hint ${phase === 'mine' ? '' : 'is-off'}`} label="Hint" onClick={askHint}><PlayIcon name="bulb" size={38} /></RoundButton>
            )}
            <RoundButton class={line ? '' : 'is-off'} label="Hear it again" onClick={() => line && talk(...again.current)}><SpeakerIcon /></RoundButton>
          </div>
        )}
        {Badge && !live && !isParty && <Badge state={state} seat={THEM} me={ME} />}{/* a sister's points are never shown, also not once the Unicorn has her seat */}
      </aside>

      <section class="play-mid" aria-label={game.title}>
        {isParty
          ? <Party line={LINES.party[game.id]} made={ownWords || Made ? [] : state.made} say={r.say} paid={paid} onAgain={() => onAgain(together)} onBack={onBack} offer={offered}>{Made && <Made state={state} r={r} />}</Party>
          : <View r={r} />}
        {card && (
          <div class="play-card" role="status">
            <button type="button" class="play-card-word" onClick={() => r.say(card)}>{card}</button>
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

/** The end of every round, the same for every round: what the two of them made, and two big buttons (offer: her sister's card, when she is home). */
function Party({ line, made, say, paid, onAgain, onBack, offer, children }) {
  const [heard, setHeard] = useState(null);
  const words = [...new Set(made.map((x) => x.w))];
  const tap = (w) => {
    setHeard(w);
    say(w);
  };
  return (
    <div class={`play-party ${words.length || children ? '' : 'is-open'}`}>
      <div class="play-head">
        <button type="button" class="play-ribbon" onClick={() => say(line)}>{line.text}</button>
        {paid > 0 && <span class="play-paid" role="img" aria-label={`${paid} sparkle`}><Twinkle size={40} /><b>+{paid}</b></span>}
      </div>
      {words.length > 0 && (
        <ul class={`play-words ${words.length > 14 ? 'is-many' : ''}`} role="list">
          {words.map((w, i) => (
            <li key={w}><button type="button" class={`play-word ${heard === w ? 'is-heard' : ''}`} style={{ '--i': i }} onClick={() => tap(w)}>{w}</button></li>
          ))}
        </ul>
      )}
      {children}
      <div class="play-choices">
        <button type="button" class="big-btn" onClick={onAgain}>{LINES.again.text}</button>
        {offer}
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
