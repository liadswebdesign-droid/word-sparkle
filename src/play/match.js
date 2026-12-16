// A match: two seats, a log of moves, and a game's rules (PLAN T5.4 SPEC). Pure: no DOM, no timers, no storage.
//
// THE GAME MODULE (one file per game, listed in index.js). Every function is pure; `data` is loadPlayData()'s object and
// ctx = { stage, rng, data, seen } belongs to ONE local seat (its stage stays on this device).
//   id, title, team              team: the two play together (no points)
//   init() -> state              plain JSON. Two fields are shared by every game, because the shell reads them:
//                                  last: null | { seat, type, words: [w] }   the move just made; words = said aloud
//                                  made: [{ w, seat }]                       what the closing party shows, in order
//   deal(ctx) -> payload         what this seat brings (tiles, ids it can read); logged as { type: 'deal', ...payload }
//   reduce(state, move, data)    the new state, or THE SAME OBJECT when the move is illegal or out of turn. Moves from
//                                the other seat are untrusted: check everything, never throw, copy no unknown field.
//   turnOf(state) -> 0 | 1 | null    whose move it is (during the deals: a seat that has not dealt); null = over
//   over(state) -> bool
//   bot(state, seat, ctx) -> move    the friend's move ({ type, ... }; the match adds n and seat)
//   optional: hint(state, seat, ctx) -> game's own shape | null      what the hint button shows her (free, unlimited)
//             ready(state, seat, ctx) -> move | null   a quiet move made for a local girl when her turn starts
//             used(state) -> [id]        what this round used up; the next round's ctx.seen, so it picks something else
//
// A MOVE is { n, seat, type, ... }: JSON under 1 KB, n = its place in the log. No stage number in a move or a state.
//
//   const m = createMatch(game, { seed, data, seats: [{ stage: 3 }, { stage: 3, bot: true }] });
//   m.start();                   // the local seats deal (a seat without a stage belongs to another tablet)
//   m.play(0, { type: 'play', ... })   // a local seat's move -> the full move (to send on), or null if refused
//   m.receive(move)              // a full move from the other tablet -> true if it was accepted
//   m.think()                    // the bot seat's move (not yet played), or null when it is not its turn
//   m.friendSits(1, 3)           // the friend takes the seat of a tablet that went away, at stage 3: same log, same state
//   m.state, m.log, m.turn, m.over, m.ctx(seat)
//   replay(game, data, log) -> state
import { createRng, hashSeed } from './rng.js';

export const MOVE_MAX_BYTES = 1024;
const isMove = (m) => !!m && typeof m === 'object' && !Array.isArray(m) && (m.seat === 0 || m.seat === 1) && typeof m.type === 'string';

/** reduce() behind a guard: the same state for anything that is not a legal move. */
function apply(game, data, state, move, n) {
  if (!isMove(move) || move.n !== n || JSON.stringify(move).length > MOVE_MAX_BYTES) return state;
  return game.reduce(state, move, data);
}

export function replay(game, data, log) {
  return log.reduce((state, move, n) => apply(game, data, state, move, n), game.init());
}

export function createMatch(game, { seed, data, seats, seen = [], log: past = [] }) {
  const log = [];
  let state = game.init();
  const ctxFor = (stage, i) => ({ stage, rng: createRng(hashSeed(`${seed}:${i}`)), data, seen });
  const ctxs = seats.map((s, i) => (Number.isInteger(s.stage) ? ctxFor(s.stage, i) : null));
  const bots = seats.map((s) => !!s.bot);

  function accept(move) {
    const next = apply(game, data, state, move, log.length);
    if (next === state) return false;
    log.push(move);
    state = next;
    return true;
  }
  past.forEach((m) => accept(m));

  /** JSON in, JSON out: what is kept here is exactly what another tablet would get. */
  const play = (seat, move) => {
    if (!ctxs[seat] || !move) return null;
    const full = JSON.parse(JSON.stringify({ ...move, n: log.length, seat }));
    return accept(full) ? full : null;
  };

  return {
    game,
    get state() { return state; },
    get log() { return log; },
    get turn() { return game.turnOf(state); },
    get over() { return game.over(state); },
    ctx: (seat) => ctxs[seat],
    start() {
      const dealt = new Set(log.filter((m) => m.type === 'deal').map((m) => m.seat));
      return seats.map((_, i) => (ctxs[i] && !dealt.has(i) ? play(i, { type: 'deal', ...game.deal(ctxs[i]) }) : null)).filter(Boolean);
    },
    play,
    friendSits(seat, stage) {
      ctxs[seat] = ctxFor(stage, seat);
      bots[seat] = true;
    },
    receive: (move) => (isMove(move) && !ctxs[move.seat] ? accept(move) : false),
    think() {
      const seat = game.turnOf(state);
      return seat !== null && bots[seat] ? game.bot(state, seat, ctxs[seat]) : null;
    },
  };
}
