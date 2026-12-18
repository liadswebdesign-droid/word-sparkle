// route: the way past the storm clouds. She reads the rules, lays arrow cards in a row and says go; a small picture of her
// follows them. Where a plan does not work she bounces off softly and hops back, and every card stays. A tap on a card takes
// it out, and the next arrow goes into its place. Any way that keeps the rules is right (route-logic.js follows the plan).
import { useMemo, useRef, useState } from 'preact/hooks';
import { play } from '../../lib/sfx.js';
import { AvatarImg } from '../../components/AvatarImg.jsx';
import { addCard, emptyRow, follow, goodStart, onward, startState, stepOn, takeCard, toEnd } from './route-logic.js';
import { countWords, pause, PuzzleFrame, ReadList, usePuzzle } from './frame.jsx';
import { Thing } from './Pic.jsx';
import { pickVariant } from './variant.js';

const TIP = 'Lay the arrows in a row. Then tap the big button to fly!';
const BUMPS = {
  edge: 'Whoa! The map stops there.',
  cloud: 'Boing! That cloud is grumpy today.',
  rule: 'Hold on! One of the rules does not like that.',
};
const MORE = 'Good start! Lay some more arrows.';
const NO_ROOM = 'No more room! Take an arrow out and try another way.';
const LOOK_RULE = 'Read the rule that glows one more time.';
const LOOK_CARD = 'Look at the arrow that glows. Where does it take you?';
const SO_FAR = 'So far, so good! What do you have to do next?';
const LONG_WAY = 'This way gets too long. Take out the arrow that glows.';
const TOGETHER = "Let's do the next arrow together.";
const SHOWN = 'See the numbers? They show a way. Lay the arrows that follow them!';
const READY = 'Your arrows look good. Tap the big button!';
const STEP_MS = 300;
const TURN = { up: 0, right: 90, down: 180, left: 270 };

const Arrow = ({ dir }) => (
  <svg viewBox="0 0 48 48" aria-hidden="true" style={{ rotate: `${TURN[dir]}deg` }}>
    <path d="M24 5L42 24H32V42H16V24H6z" fill="currentColor" stroke="currentColor" stroke-width="3" stroke-linejoin="round" />
  </svg>
);
const Cloud = () => (
  <svg viewBox="0 0 80 64" aria-hidden="true">
    <path d="M20 56C2 56 0 34 16 31 14 12 38 4 46 18 60 10 74 22 68 34 82 40 78 56 64 56z" fill="#A9A4C6" stroke="var(--c-line)" stroke-width="3.5" stroke-linejoin="round" />
    <path d="M26 33l8 4M54 33l-8 4M34 48q6-5 12 0" fill="none" stroke="var(--c-line)" stroke-width="3" stroke-linecap="round" />
    <circle cx="32" cy="40" r="2.6" fill="var(--c-line)" /><circle cx="48" cy="40" r="2.6" fill="var(--c-line)" />
  </svg>
);
const Castle = () => (
  <svg viewBox="0 0 64 64" aria-hidden="true">
    <path d="M6 58V26h5v5h5v-5h5v9h5V18h5v5h6v-5h5v17h5v-9h5v5h5v-5h5v32z" fill="#F8CFE5" stroke="var(--c-line)" stroke-width="3" stroke-linejoin="round" />
    <path d="M32 18V5l12 5-12 5" fill="var(--c-gold)" stroke="var(--c-line)" stroke-width="3" stroke-linejoin="round" />
    <path d="M25 58V47a7 7 0 0 1 14 0v11z" fill="#8B5CD6" stroke="var(--c-line)" stroke-width="3" />
  </svg>
);

export function Route({ data, seed, player, onResult, onNext }) {
  const puzzle = useMemo(() => pickVariant(data.variants, seed), [data]);
  const { map, rules } = puzzle;
  const now = useRef(null); // the truth: two quick arrows between two renders must both count
  now.current ??= emptyRow();
  const [row, draw] = useState(now.current);
  const setRow = (x) => { now.current = x; draw(x); };
  const [fly, setFly] = useState({ at: map.start, got: [], trail: [], bump: null });
  const [active, setActive] = useState(-1); // the card she is flying
  const [glow, setGlow] = useState({ rule: -1, card: -1 });
  const [dots, setDots] = useState(null);

  const p = usePuzzle({ data, onResult, onNext, tip: TIP, totalWords: countWords(rules), onHint: hint });
  const home = () => setFly({ at: map.start, got: [], trail: [], bump: null });

  function hint(step) {
    const plan = now.current.plan;
    const end = follow(puzzle, plan).end;
    const good = goodStart(puzzle, plan);
    setGlow({ rule: -1, card: -1 });
    if (step === 1) {
      if (!end) return p.speak(READY);
      if (end.why === 'rule') { setGlow({ rule: end.rule, card: end.card }); return p.speak(LOOK_RULE); }
      if (end.why !== 'short') { setGlow({ rule: -1, card: end.card }); return p.speak(LOOK_CARD); }
      if (good.length < plan.length) { setGlow({ rule: -1, card: good.length }); return p.speak(LONG_WAY); }
      return p.speak(SO_FAR);
    }
    const way = onward(puzzle, good);
    if (step === 2) {
      setRow(toEnd({ plan: way.slice(0, good.length + 1), at: 0 }));
      setGlow({ rule: -1, card: Math.min(good.length, way.length - 1) });
      play('pop');
      return p.speak(way.length <= good.length + 1 ? READY : TOGETHER);
    }
    setRow(toEnd({ plan: good, at: 0 }));
    let s = startState(puzzle);
    const spots = new Map(); // spot -> which arrows land on it (a way may cross itself)
    way.forEach((d, i) => { s = stepOn(puzzle, s, d).state; spots.set(String(s.at), [s.at, [...(spots.get(String(s.at))?.[1] ?? []), i + 1]]); });
    setDots([...spots.values()]);
    return p.speak(way.length === good.length ? READY : SHOWN);
  }

  function lay(dir) {
    if (p.isLocked()) return;
    p.touch();
    const next = addCard(now.current, dir, map.cards);
    if (next === now.current) { play('tap'); p.speak(NO_ROOM); return; }
    play('tap');
    setGlow((g) => ({ ...g, card: -1 }));
    setRow(next);
  }
  function take(i) {
    if (p.isLocked()) return;
    p.touch();
    play('pop');
    setGlow((g) => ({ ...g, card: -1 }));
    setRow(takeCard(now.current, i));
  }

  async function go() {
    const { plan } = now.current;
    if (p.isLocked() || !plan.length) return;
    p.touch();
    setGlow({ rule: -1, card: -1 });
    const r = follow(puzzle, plan);
    const full = r.end?.why === 'short' && plan.length >= map.cards;
    const walk = async () => {
      let s = startState(puzzle);
      for (let i = 1; i < r.path.length; i++) {
        const had = s.got.length;
        s = stepOn(puzzle, s, plan[i - 1]).state;
        setActive(i - 1);
        setFly({ at: s.at, got: s.got, trail: r.path.slice(0, i), bump: null });
        play(s.got.length > had ? 'sparkle' : 'hop');
        await pause(STEP_MS);
        if (!p.live.current) return;
      }
    };
    if (r.ok || (r.end.why === 'short' && !full)) {
      p.busy(true);
      await walk();
      if (!p.live.current) return;
      setActive(-1);
      p.busy(false);
      if (r.ok) { setDots(null); p.win(); return; }
      p.speak(MORE); // nothing went wrong: she may try half a plan whenever she likes
      await pause(700);
      if (p.live.current && !p.isLocked()) home();
      return;
    }
    p.miss(async () => {
      await walk();
      if (!p.live.current) return;
      if (full) { await p.speakAndWait(NO_ROOM); } else {
        const at = r.path.at(-1);
        setActive(r.end.card);
        setFly((f) => ({ ...f, bump: [r.end.at[0] - at[0], r.end.at[1] - at[1]] }));
        play('oops');
        await Promise.all([p.speakAndWait(BUMPS[r.end.why]), pause(900)]);
      }
      if (!p.live.current) return;
      setActive(-1);
      home();
    });
  }

  const at = ([x, y]) => ({ '--x': x, '--y': y });
  return (
    <PuzzleFrame p={p} kind="route">
      <div class="advp-sky">
        <div class="advp-map" style={{ '--cols': map.cols, '--rows': map.rows }}>
          {Array.from({ length: map.cols * map.rows }, (_, i) => <span key={i} class="advp-spot" style={at([i % map.cols, Math.floor(i / map.cols)])} />)}
          <span class="advp-on-map advp-home" style={at(map.start)} />
          <span class="advp-on-map advp-goal" style={at(map.goal)}><Castle /></span>
          {map.clouds.map((c) => <span key={c} class="advp-on-map advp-storm" style={at(c)}><Cloud /></span>)}
          {dots?.map(([spot, steps]) => <span key={spot} class="advp-on-map advp-way" style={at(spot)}><b>{steps.join(' ')}</b></span>)}
          {fly.trail.map((d, i) => <span key={i} class="advp-on-map advp-trail" style={at(d)} />)}
          {map.things.map((t) => <span key={t.id} class={`advp-on-map advp-item ${fly.got.includes(t.id) ? 'is-got' : ''}`} style={at(t.at)} data-thing={t.id}><Thing id={t.id} /></span>)}
          <span class={`advp-on-map advp-me ${fly.bump ? 'is-bump' : ''}`} style={{ ...at(fly.at), '--bx': fly.bump?.[0] ?? 0, '--by': fly.bump?.[1] ?? 0 }}>
            <AvatarImg recipe={player?.recipe} size={150} thumb expr={p.phase === 'done' ? 'happy' : undefined} title="" />
          </span>
        </div>
        <div class="advp-note"><ReadList p={p} rows={rules} glow={glow.rule} /></div>
      </div>
      <div class="advp-plan">
        <div class="advp-arrows" role="group" aria-label="Arrows">
          {['left', 'up', 'down', 'right'].map((d) => <button key={d} type="button" class={`advp-arrow is-${d}`} data-dir={d} aria-label={d} disabled={p.locked} onClick={() => lay(d)}><Arrow dir={d} /></button>)}
        </div>
        <div class="advp-tray" role="group" aria-label="Your arrows">
          {Array.from({ length: map.cards }, (_, i) => {
            const d = row.plan[i];
            const here = i === row.at && !p.locked ? 'is-here' : '';
            return d
              ? <button key={i} type="button" class={`advp-card ${here} ${glow.card === i ? 'is-glow' : ''} ${active === i ? 'is-active' : ''}`} data-card={i} aria-label={`${d}, take it out`} onClick={() => take(i)}><Arrow dir={d} /></button>
              : <span key={i} class={`advp-card is-empty ${here}`} />;
          })}
        </div>
        <button type="button" class="advp-go" aria-label="Go" disabled={p.locked} data-ready={row.plan.length ? '' : undefined} onClick={go}>
          <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M15 8L39 24 15 40z" fill="currentColor" stroke="currentColor" stroke-width="5" stroke-linejoin="round" /></svg>
        </button>
      </div>
    </PuzzleFrame>
  );
}
