// Plays whole rounds without a screen: for the tests and for tuning the friend (rounds.test.js).
//   player(state, ctx) -> move   the girl's move on her turn (ready() has already been asked)
import { createMatch } from './match.js';
import { movesFor, playMove } from './board.js';
import { createRng, int } from './rng.js';
import { dictOf } from './dict.js';

export const PLAYERS = {
  /** A random legal word each turn. */
  plain: (state, ctx, rng) => {
    const moves = movesFor(state, 0, ctx.data, ctx.stage);
    return moves.length ? playMove(state, 0, moves[int(rng, moves.length)].at, ctx) : { type: 'pass' };
  },
  /** A girl who finds it hard: any legal word of at most three letters. */
  short: (state, ctx, rng) => {
    const all = movesFor(state, 0, ctx.data, ctx.stage);
    const few = all.filter((m) => m.w.length <= 3);
    const moves = few.length ? few : all;
    return moves.length ? playMove(state, 0, moves[int(rng, moves.length)].at, ctx) : { type: 'pass' };
  },
  /** The most points there are. */
  strong: (state, ctx) => {
    const m = movesFor(state, 0, ctx.data, ctx.stage).sort((a, b) => b.pts - a.pts)[0];
    return m ? playMove(state, 0, m.at, ctx) : { type: 'pass' };
  },
  /** Word Garden: any word she can read that is not there yet. */
  grow: (state, ctx, rng) => {
    const own = ctx.data.gardens.find((g) => g.id === state.id).s;
    const words = dictOf(ctx.data).buildable(state.tiles, Math.max(own, ctx.stage)).filter((x) => !state.made.some((m) => m.w === x.w));
    return { type: 'grow', use: words[int(rng, words.length)].use };
  },
};

/** One round against the friend, both at the same stage. Throws if it does not end or a move is refused. */
export function playRound(game, { data, stage, seed, player = (state, ctx) => game.bot(state, 0, ctx), seen }) {
  const m = createMatch(game, { seed, data, seen, seats: [{ stage }, { stage, bot: true }] });
  const rng = createRng(`player:${seed}`);
  m.start();
  for (let n = 0; !m.over; n++) {
    if (n > 200) throw new Error(`${game.id}: the round does not end (stage ${stage}, seed ${seed})`);
    const seat = m.turn;
    const move = seat === 1 ? m.think() : game.ready?.(m.state, 0, m.ctx(0)) ?? player(m.state, m.ctx(0), rng);
    if (!m.play(seat, move)) throw new Error(`${game.id}: refused ${JSON.stringify(move)} (stage ${stage}, seed ${seed})`);
  }
  return m;
}

/**
 * The same round on two tablets that share nothing but the moves, each girl at her own stage, every move carried as text.
 * player(game, state, seat, ctx) -> move. Returns both matches; throws if a move is refused or the two ever differ.
 */
export function playPair(game, { data, stages, seed, seen = [[], []], player = (g, state, seat, ctx) => g.bot(state, seat, ctx) }) {
  const tablets = [0, 1].map((me) => createMatch(game, { seed: `${seed}:${me}`, data, seen: seen[me], seats: [0, 1].map((seat) => (seat === me ? { stage: stages[me] } : {})) }));
  const carry = (from, move) => {
    if (!move || !tablets[1 - from].receive(JSON.parse(JSON.stringify(move)))) throw new Error(`${game.id}: not carried ${JSON.stringify(move)} (seed ${seed})`);
    if (JSON.stringify(tablets[0].state) !== JSON.stringify(tablets[1].state)) throw new Error(`${game.id}: the tablets differ (seed ${seed})`);
  };
  for (const me of [0, 1]) for (const move of tablets[me].start()) carry(me, move);
  for (let n = 0; !tablets[0].over; n++) {
    if (n > 200) throw new Error(`${game.id}: the round does not end (seed ${seed})`);
    const seat = tablets[0].turn;
    const t = tablets[seat];
    const move = game.ready?.(t.state, seat, t.ctx(seat)) ?? player(game, t.state, seat, t.ctx(seat));
    const full = t.play(seat, move);
    if (!full) throw new Error(`${game.id}: refused ${JSON.stringify(move)} (seed ${seed})`);
    carry(seat, full);
  }
  return tablets;
}
