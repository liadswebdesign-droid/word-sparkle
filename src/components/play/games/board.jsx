// Word Board's screen: the board, her six tiles, swap and done. Tap a tile and then a square, or drag it there; a laid
// tile taps back to her tray until she presses done. Rules: src/play/board.js. Contract: components/play/views.js.
import { useEffect, useRef, useState } from 'preact/hooks';
import { check, HEARTS, playMove, SIZE, STAR, swapMove, wordsAt } from '../../../play/board.js';
import { play } from '../../../lib/sfx.js';
import { SceneBg } from '../../scene/SceneBg.jsx';
import { RoundButton } from '../../RoundButton.jsx';
import { Heart, PlayIcon, Tile, Tray, useDrag } from '../parts.jsx';

export const id = 'board';
export const tint = 'var(--c-lilac-200)';

const HEART = new Set(HEARTS);
const RETURN_MS = 620; // an unknown word stays a moment, wobbles, then drifts back

export default function View({ r }) {
  const { state, data, me, mine, hint } = r;
  const rack = state.racks[me];
  const [lay, setLay] = useState({ for: state, at: [] }); // her laid tiles: [[place in the tray, square]], for this state only
  const at = lay.for === state ? lay.at : [];
  const setAt = (list) => setLay({ for: state, at: list });
  const [picked, setPicked] = useState(null);
  const [wobble, setWobble] = useState(false);
  const [heard, setHeard] = useState(null);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => { setPicked(null); setHeard(null); setWobble(false); }, [state]);
  useEffect(() => { if (hint.step) { setAt([]); setPicked(null); } }, [hint.tick]);

  const isLaid = (p) => at.some((x) => x[0] === p);
  const free = (c) => !state.cells[c] && !at.some((x) => x[1] === c);
  const put = (p, c) => {
    if (!mine || wobble || !free(c)) return false;
    setAt([...at.filter((x) => x[0] !== p), [p, c]]);
    setPicked(null);
    play('pop');
    return true;
  };
  const takeBack = (p) => {
    setAt(at.filter((x) => x[0] !== p));
    play('tap');
    return true;
  };
  const bind = useDrag({
    on: mine && !wobble,
    tap: (p) => {
      if (isLaid(p)) return takeBack(p);
      play('tap');
      setPicked(picked === p ? null : p);
    },
    drop: (p, to) => (to === 'tray' ? isLaid(p) && takeBack(p) : to[0] === 'c' && put(p, Number(to.slice(1)))),
  });

  function done() {
    if (wobble) return;
    const seen = check(state, me, at, data);
    if (seen.ok) return void r.send(playMove(state, me, at, r.ctx));
    r.wrong(seen.why);
    setWobble(true);
    timer.current = setTimeout(() => {
      setWobble(false);
      if (seen.why === 'word') setAt([]); // a tile in the wrong place stays, so she can move it
    }, RETURN_MS);
  }

  const hear = (c) => {
    const words = wordsAt(state.cells, c);
    if (!words.length) return;
    r.say(words[0].w);
    setHeard(words[0].at);
  };

  const showing = r.phase === 'cheer' || r.phase === 'show';
  const gold = new Set(showing ? state.last.at : heard ?? []);
  const first = state.cells.every((c) => !c);
  const hinted = new Map(hint.of && mine ? hint.of.at.map(([p, c]) => [c, p]) : []);
  const places = new Set(hinted.values());
  return (
    <div class="wb">
      <div class="wb-board" role="group" aria-label="The board">
        {state.cells.map((cell, c) => {
          const name = `row ${Math.floor(c / SIZE) + 1}, ${(c % SIZE) + 1}`;
          if (cell) {
            return (
              <button key={c} type="button" class={`wb-cell play-tile is-n${cell.t.length} ${cell.seat === me ? 'is-mine' : 'is-theirs'} ${gold.has(c) ? 'is-gold' : ''}`}
                aria-label={`${cell.t}, ${name}`} onClick={() => hear(c)}><span>{cell.t}</span></button>
            );
          }
          const here = at.find((x) => x[1] === c);
          const ghost = hint.step === 2 && hinted.has(c) && !here;
          const isStar = c === STAR;
          return (
            <div key={c} class={`wb-square ${isStar ? 'is-star' : HEART.has(c) ? 'is-heart' : ''} ${isStar && first && !here ? 'is-calling' : ''} ${ghost ? 'is-ghost' : ''}`}
              data-drop={here ? undefined : `c${c}`}>
              {here ? (
                <Tile t={rack[here[0]]} class={`is-laid ${wobble ? 'is-muddled' : ''}`} label={`take back ${rack[here[0]]}`} {...bind(here[0])} />
              ) : (
                <button type="button" class="wb-spot" aria-label={isStar ? `star, ${name}` : HEART.has(c) ? `heart, ${name}` : name}
                  aria-disabled={picked === null} onClick={() => picked !== null && put(picked, c)}>
                  {ghost ? <b>{rack[hinted.get(c)]}</b> : isStar ? <Star /> : HEART.has(c) ? <Heart size={30} /> : null}
                </button>
              )}
            </div>
          );
        })}
      </div>
      <Tray r={r} ready={at.length > 0 && !wobble} onDone={done}
        left={<RoundButton class={`play-tool ${mine ? '' : 'is-off'}`} label="New tiles" onClick={() => mine && !wobble && r.send(swapMove(state, me, r.ctx) ?? {})}><PlayIcon name="swap" size={36} /></RoundButton>}>
        {rack.map((t, p) => (
          <span key={p} class="play-slot">
            {!isLaid(p) && (
              <Tile key={`${t}${state.turns[me]}`} t={t} class={`${picked === p ? 'is-picked' : ''} ${hint.step && places.has(p) && mine ? 'is-hinted' : ''}`} {...bind(p)} aria-pressed={picked === p} />
            )}
          </span>
        ))}
      </Tray>
    </div>
  );
}

export const Backdrop = () => <SceneBg scene="book-tower" badge={false} />;

/** Points: hearts beside each player, the friend's smaller. Only while they play; the party has none. */
export function Badge({ state, seat, me }) {
  const { last } = state;
  const plus = last?.type === 'play' && last.seat === seat ? last.pts : 0;
  return (
    <span class={`wb-points ${seat === me ? 'is-big' : ''}`} aria-label={`${state.pts[seat]} hearts`}>
      <Heart size={seat === me ? 34 : 22} />
      <b key={state.pts[seat]}>{state.pts[seat]}</b>
      {plus > 0 && <i key={state.turns[seat]} aria-hidden="true">+{plus}</i>}
    </span>
  );
}

const STAR_PATH = 'M16 3.500l3.700 7.800 8.600 1.100-6.300 5.900 1.600 8.500L16 22.600l-7.600 4.200L10 18.300l-6.300-5.900 8.600-1.100z';
const Star = () => (
  <svg width="38" height="38" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
    <path d={STAR_PATH} fill="var(--c-wand)" stroke="var(--c-wand-deep)" stroke-width="2.500" stroke-linejoin="round" />
  </svg>
);

export function Art() {
  const tile = (x, y, t, fill = 'var(--c-cloud)') => (
    <g key={`${x}${y}`}>
      <rect x={x} y={y + 5} width="44" height="44" rx="12" fill="var(--c-lilac-300)" stroke="var(--c-line)" stroke-width="3.500" />
      <rect x={x} y={y} width="44" height="44" rx="12" fill={fill} stroke="var(--c-line)" stroke-width="3.500" />
      <text x={x + 22} y={y + 23} text-anchor="middle" dominant-baseline="central" font-family="Andika, system-ui, sans-serif" font-size="30" fill="var(--c-ink)">{t}</text>
    </g>
  );
  return (
    <svg viewBox="0 0 200 190" aria-hidden="true" focusable="false">
      <rect x="12" y="8" width="176" height="174" rx="26" fill="var(--c-cream)" stroke="var(--c-line)" stroke-width="4" />
      {[0, 1, 2].map((y) => [0, 1, 2].map((x) => <rect key={`${x}-${y}`} x={28 + x * 50} y={23 + y * 50} width="44" height="44" rx="12" fill="var(--c-lilac-100)" />))}
      {tile(28, 73, 'f')}{tile(78, 73, 'u')}{tile(128, 73, 'n')}
      {tile(78, 23, 's', 'var(--c-petal-100)')}{tile(78, 123, 'n', 'var(--c-petal-100)')}
      <g transform="translate(134 27)"><Heart size={32} /></g>
    </svg>
  );
}
