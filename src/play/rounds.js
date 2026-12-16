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
export function playRound(game, { data, stage, seed, player, seen }) {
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
