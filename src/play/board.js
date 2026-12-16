// Word Board: lay words on a 7 x 7 board, touching what is there (PLAN T5.4 SPEC). Rules only; the screen is
// components/play/games/board.jsx. Contract: match.js.
//
// Moves
//   { type: 'deal', rack: [6 tiles] }
//   { type: 'play', at: [[rackPlace, square], ...], draw: [tiles] }   one word laid in a line; draw fills the used places
//   { type: 'swap', draw: [6 tiles] }     new tiles; does not use up her turn
//   { type: 'pass' }                      only when nothing fits anywhere (ready() and bot() use it, no button does)
// The new tiles ride inside the move because they depend on her stage: they are made on her own tablet, and the log
// stays enough to rebuild the round. Squares are 0..48, left to right, top to bottom.
// Points: 1 for every tile in every new word, +2 for each heart square covered.
import { dictOf, step } from './dict.js';
import { int, shuffled } from './rng.js';

export const SIZE = 7;
export const RACK = 6;
export const TURNS = 5;
export const STAR = 24;
export const HEARTS = [3, 8, 12, 21, 27, 36, 40, 45];
const HEART = new Set(HEARTS);
const SQUARES = SIZE * SIZE;
const NONE = [];

const isTile = (t) => typeof t === 'string' && /^[a-z]{1,4}$/.test(t);
const isTiles = (a, n) => Array.isArray(a) && a.length === n && a.every(isTile);
const isInt = (x, below) => Number.isInteger(x) && x >= 0 && x < below;
const set = (list, i, v) => list.map((x, k) => (k === i ? v : x));
const colOf = (i) => i % SIZE;
const rowOf = (i) => Math.floor(i / SIZE);

const init = () => ({ cells: Array(SQUARES).fill(null), racks: [null, null], turns: [0, 0], pts: [0, 0], idle: 0, last: null, made: [] });
// over: both have had their turns, or nothing fits any more for either (two passes in a row: the board is full)
const over = (s) => s.idle >= 2 || (s.turns[0] >= TURNS && s.turns[1] >= TURNS);
const dealing = (s) => (s.racks[0] ? (s.racks[1] ? null : 1) : 0);
const turnOf = (s) => (over(s) ? null : dealing(s) ?? (s.turns[0] <= s.turns[1] ? 0 : 1));

/** The squares of the unbroken run of tiles through square i. dir: 1 = across, SIZE = down. */
function runThrough(cells, i, dir) {
  const pos = dir === 1 ? colOf(i) : rowOf(i);
  let from = 0;
  let to = 0;
  while (pos - from > 0 && cells[i - (from + 1) * dir]) from++;
  while (pos + to < SIZE - 1 && cells[i + (to + 1) * dir]) to++;
  return Array.from({ length: from + to + 1 }, (_, k) => i + (k - from) * dir);
}

/** The words a tile on the board belongs to: [{ w, at }], across first. */
export function wordsAt(cells, i) {
  return [1, SIZE].map((dir) => runThrough(cells, i, dir)).filter((r) => r.length > 1).map((r) => ({ w: r.map((c) => cells[c].t).join(''), at: r }));
}

/**
 * Looks at tiles laid on the board: { ok: true, words: [{ w, at: [squares] }], pts } or { ok: false, why, word? }.
 * why: 'bad' (not a legal thing to send), 'star' (the first word covers the star), 'line', 'gap', 'touch', 'short',
 * 'word' (unknown; `word` names it). The screen and reduce() share this, so they never disagree.
 */
export function check(state, seat, at, data) {
  const dict = dictOf(data);
  const no = (why, word) => ({ ok: false, why, word });
  const rack = state.racks[seat];
  if (!rack || !Array.isArray(at) || at.length < 1 || at.length > RACK) return no('bad');
  if (!at.every((p) => Array.isArray(p) && p.length === 2 && isInt(p[0], RACK) && isInt(p[1], SQUARES) && !state.cells[p[1]])) return no('bad');
  if (new Set(at.map((p) => p[0])).size !== at.length || new Set(at.map((p) => p[1])).size !== at.length) return no('bad');

  const cells = state.cells.slice();
  at.forEach(([r, c]) => { cells[c] = { t: rack[r], seat }; });
  const squares = at.map((p) => p[1]);
  const first = state.cells.every((c) => !c);
  if (first && !squares.includes(STAR)) return no('star');
  const across = squares.every((c) => rowOf(c) === rowOf(squares[0]));
  const down = squares.every((c) => colOf(c) === colOf(squares[0]));
  if (!across && !down) return no('line');
  const dir = across ? 1 : SIZE;
  const main = runThrough(cells, squares[0], dir);
  if (!squares.every((c) => main.includes(c))) return no('gap');
  const runs = [main, ...squares.map((c) => runThrough(cells, c, dir === 1 ? SIZE : 1))].filter((r) => r.length > 1);
  if (!first && !runs.some((r) => r.some((c) => state.cells[c]))) return no('touch');
  if (!runs.length) return no('short');
  const words = runs.map((r) => ({ w: r.map((c) => cells[c].t).join(''), at: r }));
  const unknown = words.find((x) => !dict.isWord(x.w));
  if (unknown) return no('word', unknown.w);
  return { ok: true, words, pts: runs.reduce((n, r) => n + r.length, 0) + 2 * squares.filter((c) => HEART.has(c)).length };
}

function reduce(state, move, data) {
  const { seat, type } = move;
  if (type === 'deal') {
    if (state.racks[seat] || !isTiles(move.rack, RACK)) return state;
    return { ...state, racks: set(state.racks, seat, move.rack.slice()), last: { seat, type, words: NONE } };
  }
  if (dealing(state) !== null || turnOf(state) !== seat) return state;
  if (type === 'swap') {
    if (!isTiles(move.draw, RACK)) return state;
    return { ...state, racks: set(state.racks, seat, move.draw.slice()), last: { seat, type, words: NONE } };
  }
  const turns = set(state.turns, seat, state.turns[seat] + 1);
  if (type === 'pass') return { ...state, turns, idle: state.idle + 1, last: { seat, type, words: NONE } };
  if (type !== 'play') return state;
  const seen = check(state, seat, move.at, data);
  if (!seen.ok || !isTiles(move.draw, move.at.length)) return state;
  const cells = state.cells.slice();
  const rack = state.racks[seat].slice();
  move.at.forEach(([r, c], k) => {
    cells[c] = { t: rack[r], seat };
    rack[r] = move.draw[k];
  });
  const words = seen.words.map((x) => x.w);
  return {
    cells, turns, idle: 0,
    racks: set(state.racks, seat, rack),
    pts: set(state.pts, seat, state.pts[seat] + seen.pts),
    last: { seat, type, words, pts: seen.pts, at: [...new Set(seen.words.flatMap((x) => x.at))] }, // at: their squares
    made: [...state.made, ...words.map((w) => ({ w, seat }))],
  };
}

// ---- finding moves ------------------------------------------------------------------------------------------------

/**
 * Walks every place a word at or below the stage fits, along all 14 lines, through the letter tree (so the cost follows
 * the words that fit, not the size of the list). rack: the tiles to lay, or null for any tile of
 * tilesUpTo(stage) as often as needed. found({ at: [[place in that list, square], ...], w, pts }): w = the word along
 * the laid line; return true to stop.
 */
function walkBoard(cells, rack, data, stage, found) {
  const dict = dictOf(data);
  const first = cells.every((c) => !c);
  let stop = false;
  for (const dir of [1, SIZE]) {
    const side = dir === 1 ? SIZE : 1;
    // for an empty square beside tiles of the crossing line: the letters before and after it
    const cross = cells.map((c, i) => {
      if (c) return null;
      const run = runThrough(cells, i, side);
      if (run.length < 2) return null;
      const text = (a) => a.map((k) => cells[k].t).join('');
      return { before: step(dict.root, text(run.filter((k) => k < i))), after: text(run.filter((k) => k > i)), n: run.length };
    });
    for (let line = 0; line < SIZE; line++) {
      const at = (k) => line * side + k * dir;
      for (let start = 0; start < SIZE && !stop; start++) {
        if (start > 0 && cells[at(start - 1)]) continue;
        const used = Array(RACK).fill(false);
        const placed = [];
        const walk = (k, node, text, touched, extra) => {
          const here = k < SIZE ? cells[at(k)] : null;
          if (here) {
            const next = step(node, here.t);
            if (next && next.m <= stage) walk(k + 1, next, text + here.t, true, extra);
            return;
          }
          if (placed.length && node.s <= stage && k - start > 1 && (first ? placed.some((p) => p[1] === STAR) : touched)) {
            if (found({ at: placed.map((p) => p.slice()), w: text, pts: k - start + extra })) stop = true;
          }
          if (k >= SIZE || placed.length >= RACK) return;
          const sq = at(k);
          const x = cross[sq];
          const lay = (r, t, next) => {
            if (x) {
              const end = step(step(x.before, t), x.after);
              if (!end || end.s > stage) return;
            }
            placed.push([r, sq]);
            walk(k + 1, next, text + t, touched || !!x, extra + (x ? x.n : 0) + (HEART.has(sq) ? 2 : 0));
            placed.pop();
          };
          if (!rack) {
            for (const b of dict.branches(node, stage)) if (!stop) lay(b.r, b.t, b.next);
            return;
          }
          const tried = new Set();
          for (let r = 0; r < RACK; r++) {
            const t = rack[r];
            if (used[r] || tried.has(t)) continue;
            tried.add(t);
            const next = step(node, t);
            if (!next || next.m > stage) continue;
            used[r] = true;
            lay(r, t, next);
            used[r] = false;
          }
        };
        walk(start, dict.root, '', false, 0);
      }
    }
  }
}

/** Every legal play of this seat made only of words at or below the stage: [{ at, w, pts }]. */
export function movesFor(state, seat, data, stage) {
  const rack = state.racks[seat];
  const out = [];
  const singles = new Set(); // one tile that makes a word both ways is found twice
  walkBoard(state.cells, rack, data, stage, (m) => {
    const key = m.at.length === 1 && `${rack[m.at[0][0]]}${m.at[0][1]}`;
    if (key && singles.has(key)) return;
    if (key) singles.add(key);
    out.push(m);
  });
  return out;
}

// ---- tiles (made on the seat's own tablet) ------------------------------------------------------------------------
const isVowel = (t) => /^[aeiou]/.test(t);

function weighted(rng, list) {
  let x = rng() * list.reduce((n, e) => n + e.weight, 0);
  for (const e of list) if ((x -= e.weight) < 0) return e.t;
  return list[list.length - 1].t;
}

/** Fills the null places of a rack with tiles of her stage: 2 or 3 vowels in all, no more than two of a kind. */
function fill(places, { stage, rng, data }) {
  // letter teams she is learning now come a little more often than the words alone would bring them
  const all = dictOf(data).tilesUpTo(stage).map((e) => ({ t: e.t, weight: e.n * (e.t.length > 1 && e.s >= stage - 1 ? 3 : 1) }));
  const vowels = all.filter((e) => isVowel(e.t));
  const others = all.filter((e) => !isVowel(e.t));
  const rack = places.slice();
  const want = 2 + (rng() < 0.4 ? 1 : 0);
  for (const i of rack.map((t, k) => (t ? -1 : k)).filter((k) => k >= 0)) {
    const from = rack.filter((t) => t && isVowel(t)).length < want ? vowels : others;
    const fresh = from.filter((e) => rack.filter((t) => t === e.t).length < (isVowel(e.t) ? 2 : 1));
    rack[i] = weighted(rng, fresh.length ? fresh : from);
  }
  return rack;
}

/** A full rack from scratch that always holds a word: one word's own tiles first, the rest around it, then mixed. */
export function dealRack(ctx) {
  const dict = dictOf(ctx.data);
  const taught = new Set(dict.tilesUpTo(ctx.stage).map((e) => e.t));
  const good = dict.entriesUpTo(ctx.stage).filter((e) => !dict.isRare(e.w) && e.tiles.length >= 2 && e.tiles.length <= 4 && e.w.length > 2 && e.tiles.every((t) => taught.has(t)));
  const word = good[int(ctx.rng, good.length)].tiles;
  return shuffled(ctx.rng, fill(Array.from({ length: RACK }, (_, i) => word[i] ?? null), ctx));
}

/** The tiles drawn after laying `at`: with them her places hold a word again (a few tries; ready() covers the rest). */
export function drawFor(state, seat, at, ctx) {
  const used = at.map((p) => p[0]);
  const kept = state.racks[seat].map((t, i) => (used.includes(i) ? null : t));
  let rack;
  for (let tries = 0; tries < 60; tries++) {
    rack = fill(kept, ctx);
    const words = dictOf(ctx.data).buildable(rack, ctx.stage).filter((x) => x.w.length > 2 && !dictOf(ctx.data).isRare(x.w));
    if (words.length >= (tries < 30 ? 3 : 1)) break;
  }
  return used.map((i) => rack[i]);
}

export const playMove = (state, seat, at, ctx) => ({ type: 'play', at, draw: drawFor(state, seat, at, ctx) });

/**
 * New tiles with which something fits on this board; null when nothing could. A few racks are tried first; on a crowded
 * board the search turns round: it looks for any word that still fits somewhere and deals the tiles for it.
 */
export function swapMove(state, seat, ctx) {
  for (let tries = 0; tries < 6; tries++) {
    const draw = dealRack(ctx);
    if (movesFor({ ...state, racks: set(state.racks, seat, draw) }, seat, ctx.data, ctx.stage).length) return { type: 'swap', draw };
  }
  const tiles = dictOf(ctx.data).tilesUpTo(ctx.stage).map((e) => e.t);
  let seen = 0;
  let best = null;
  walkBoard(state.cells, null, ctx.data, ctx.stage, (m) => {
    if (m.w.length > 2 && ctx.rng() < 1 / ++seen) best = m; // each find is as likely as any other
    else best ??= m;
  });
  if (!best) return null;
  return { type: 'swap', draw: shuffled(ctx.rng, fill(Array.from({ length: RACK }, (_, i) => (best.at[i] ? tiles[best.at[i][0]] : null)), ctx)) };
}

/** When nothing she holds fits: new tiles, quietly. When nothing could ever fit: the turn goes on by itself. */
const ready = (state, seat, ctx) => (movesFor(state, seat, ctx.data, ctx.stage).length ? null : swapMove(state, seat, ctx) ?? { type: 'pass' });

/** A friendly, short word worth having: { at, w }. The same answer for the same board, so step two matches step one. */
function hint(state, seat, ctx) {
  const { isRare } = dictOf(ctx.data);
  const worth = (m) => Math.min(m.pts, 8) - Math.abs(m.w.length - 4) - (isRare(m.w) ? 6 : 0) - (state.made.some((x) => x.w === m.w) ? 4 : 0);
  const best = movesFor(state, seat, ctx.data, ctx.stage).sort((a, b) => worth(b) - worth(a) || (a.w < b.w ? -1 : 1))[0];
  return best ? { at: best.at, w: best.w } : null;
}

// How often the friend aims a little past her instead of just behind, and only when she is ahead (tuned in
// rounds.test.js: against a plain player the girl is ahead or level in 70-90% of rounds at every stage).
const PASS_HER = 0.08;
const ROOM = 4; // this many free ways through = an open board

/** How open a board is: the tiles a new word could still cross, two or more squares clear of everything else. */
function ways(cells) {
  const clear = (i, dir) => {
    const side = dir === 1 ? SIZE : 1;
    const pos = side === 1 ? colOf(i) : rowOf(i);
    return !cells[i] && !(pos > 0 && cells[i - side]) && !(pos < SIZE - 1 && cells[i + side]) ;
  };
  let n = 0;
  for (let i = 0; i < SQUARES; i++) {
    if (!cells[i]) continue;
    for (const dir of [1, SIZE]) {
      const pos = dir === 1 ? colOf(i) : rowOf(i);
      if ((pos > 0 && cells[i - dir]) || (pos < SIZE - 1 && cells[i + dir])) continue;
      let free = 0;
      for (let k = pos - 1; k >= 0 && clear(i - (pos - k) * dir, dir) && !(k > 0 && cells[i - (pos - k + 1) * dir]); k--) free++;
      for (let k = pos + 1; k < SIZE && clear(i + (k - pos) * dir, dir) && !(k < SIZE - 1 && cells[i + (k - pos + 1) * dir]); k++) free++;
      if (free >= 2) n++;
    }
  }
  return n;
}

function waysAfter(state, seat, move) {
  const cells = state.cells.slice();
  move.at.forEach(([r, c]) => { cells[c] = { t: state.racks[seat][r], seat }; });
  return ways(cells);
}

function bot(state, seat, ctx) {
  const moves = movesFor(state, seat, ctx.data, ctx.stage);
  if (!moves.length) return ready(state, seat, ctx);
  const gap = state.pts[1 - seat] - state.pts[seat];
  const aim = gap > 2 && ctx.rng() < PASS_HER ? gap + 1 + int(ctx.rng, 2) : gap - int(ctx.rng, 3);
  const old = new Set(state.made.map((x) => x.w));
  const { isRare } = dictOf(ctx.data);
  // nearest to the aim; then, of those, an everyday word not yet on the board and a real one (3+ letters) before "at"
  const far = (m) => Math.abs(m.pts - aim) + (old.has(m.w) ? 0.6 : 0) + (m.w.length < 3 ? 0.3 : 0) + (isRare(m.w) ? 2 : 0);
  const ranked = shuffled(ctx.rng, moves).map((m) => ({ m, far: far(m) })).sort((a, b) => a.far - b.far);
  // of the near ones, the first that leaves the board open, so the two of them never run out of places
  let best = null;
  for (const x of ranked.slice(0, 30)) {
    if (best && x.far > ranked[0].far + (gap > 0 ? 1 : 0.5)) break;
    const room = waysAfter(state, seat, x.m);
    if (!best || room > best.room) best = { m: x.m, room };
    if (room >= ROOM) break;
  }
  return playMove(state, seat, best.m.at, ctx);
}

export const board = {
  id: 'board', title: 'Word Board', team: false,
  init, deal: (ctx) => ({ rack: dealRack(ctx) }), reduce, turnOf, over, bot, hint, ready,
};
