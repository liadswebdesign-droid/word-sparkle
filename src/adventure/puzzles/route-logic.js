// The way past the storm clouds, pure (no DOM): the map, her plan of arrow cards, and the rules she reads. Route.jsx draws
// it, the content build proves that every map has a way within its cards and that every rule matters.
//
//   map    { cols, rows, start: [x, y], goal: [x, y], clouds: [[x, y], ...], things: [{ id, pic, at: [x, y] }], cards: 9 }
//   rules  [{ text, rule }]  text = what she reads, rule = the same thing as data:
//     { get: ['hat', 'map'] }       she has to pass these before the castle, in any order
//     { order: ['kite', 'robot'] }  these too, in this order (passing a later one early breaks it)
//     { last: 'lamp' }              only when she has everything else
//     { avoid: 'bat' }              never land on one (every thing whose id starts with it: bat, bat2)
//     { away: 'bird' }              not even on the spot beside it
//     { never: 'left' }             an arrow she may not use
//     { until: ['up', 'kite'] }     that arrow only after she has the thing
//     { noTwice: true }             not the same arrow two times in a row
//     { once: true }                no spot two times
export const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
export const DIR_NAMES = Object.keys(DIRS);

const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const has = (list, at) => list.some((p) => same(p, at));
const kindOf = (id) => id.replace(/\d+$/, '');
const isOne = (id, name) => id === name || kindOf(id) === name;
/** The things she has to fetch. */
export const wanted = ({ map, rules }) => map.things.filter((t) => rules.some(({ rule: r }) =>
  (r.get ?? r.order ?? (r.last ? [r.last] : [])).some((name) => isOne(t.id, name)))).map((t) => t.id);

export const startState = (puzzle) => ({ at: puzzle.map.start, got: [], seen: [puzzle.map.start], last: null });

/**
 * One card. Returns { state } or { bump } with why it fails: { why: 'edge' | 'cloud' | 'rule', rule?: index, at }, where
 * `at` is the spot she bounced off.
 */
export function stepOn(puzzle, s, dir) {
  const { map, rules } = puzzle;
  const at = [s.at[0] + DIRS[dir][0], s.at[1] + DIRS[dir][1]];
  const bump = (why, rule) => ({ bump: { why, rule, at } });
  if (at[0] < 0 || at[1] < 0 || at[0] >= map.cols || at[1] >= map.rows) return bump('edge');
  if (has(map.clouds, at)) return bump('cloud');
  const here = map.things.filter((t) => same(t.at, at)).map((t) => t.id);
  const fetch = wanted(puzzle);
  const fresh = here.filter((id) => fetch.includes(id) && !s.got.includes(id));
  const got = [...s.got, ...fresh];
  const atGoal = same(at, map.goal);
  for (const [i, { rule: r }] of rules.entries()) {
    const ok =
      r.get ? !atGoal || fetch.filter((id) => r.get.some((n) => isOne(id, n))).every((id) => got.includes(id))
        : r.order ? fresh.every((id) => { const k = r.order.indexOf(id); return k < 1 || s.got.includes(r.order[k - 1]); }) && (!atGoal || r.order.every((id) => got.includes(id)))
          : r.last ? (!fresh.includes(r.last) || fetch.every((id) => got.includes(id))) && (!atGoal || got.includes(r.last))
            : r.avoid ? !here.some((id) => isOne(id, r.avoid))
              : r.away ? !map.things.some((t) => isOne(t.id, r.away) && Math.abs(t.at[0] - at[0]) + Math.abs(t.at[1] - at[1]) <= 1)
                : r.never ? dir !== r.never
                  : r.until ? dir !== r.until[0] || s.got.some((id) => isOne(id, r.until[1]))
                    : r.noTwice ? dir !== s.last
                      : r.once ? !has(s.seen, at)
                        : false;
    if (!ok) return bump('rule', i);
  }
  return { state: { at, got, seen: [...s.seen, at], last: dir }, home: atGoal };
}

/**
 * Follows a whole plan: { ok, path, got, end }. path = the spots she stands on, start first. end (when it is not ok) =
 * { why, rule?, at?, card } with the card that failed, or { why: 'short', card: plan.length } when the cards run out.
 * Cards after the castle do not matter.
 */
export function follow(puzzle, plan) {
  let s = startState(puzzle);
  for (const [card, dir] of plan.entries()) {
    const r = stepOn(puzzle, s, dir);
    if (r.bump) return { ok: false, path: s.seen, got: s.got, end: { ...r.bump, card } };
    s = r.state;
    if (r.home) return { ok: true, path: s.seen, got: s.got, end: null };
  }
  return { ok: false, path: s.seen, got: s.got, end: { why: 'short', card: plan.length } };
}

/** The shortest plan to the castle that keeps every rule and begins with `prefix`, within map.cards cards; null if none. */
export function solve(puzzle, prefix = []) {
  let s = startState(puzzle);
  for (const [i, d] of prefix.entries()) {
    const r = stepOn(puzzle, s, d);
    if (r.bump) return null;
    if (r.home) return prefix.slice(0, i + 1);
    s = r.state;
  }
  const once = puzzle.rules.some(({ rule }) => rule.once);
  const id = (x) => [x.at, [...x.got].sort(), x.last, once ? x.seen : ''].join('|');
  let front = [{ s, plan: prefix }];
  const been = new Set([id(s)]);
  for (let n = prefix.length; n < puzzle.map.cards && front.length; n++) {
    const next = [];
    for (const x of front) {
      for (const d of DIR_NAMES) {
        const r = stepOn(puzzle, x.s, d);
        if (r.bump) continue;
        const plan = [...x.plan, d];
        if (r.home) return plan;
        const k = id(r.state);
        if (!been.has(k)) { been.add(k); next.push({ s: r.state, plan }); }
      }
    }
    front = next;
  }
  return null;
}

const BACK = { up: 'down', down: 'up', left: 'right', right: 'left' };
/** solve(), but of two ways that are equally short the one that does not take her last card straight back. */
export function onward(puzzle, plan) {
  const way = solve(puzzle, plan);
  const back = BACK[plan.at(-1)];
  if (!way || way[plan.length] !== back) return way;
  for (const d of DIR_NAMES) {
    const other = d !== back && solve(puzzle, [...plan, d]);
    if (other && other.length === way.length) return other;
  }
  return way;
}

/**
 * How much of her plan can stay: the longest beginning that still leads to the castle within the cards. A last card that
 * the way has to take straight back (into a dead end and out again) does not count, unless nothing is won by that.
 */
export function goodStart(puzzle, plan) {
  let n = plan.length;
  while (n > 0 && !solve(puzzle, plan.slice(0, n))) n--;
  for (; n > 0; n--) {
    const way = onward(puzzle, plan.slice(0, n));
    if (way[n] !== BACK[plan[n - 1]] || solve(puzzle, plan.slice(0, n - 1)).length >= way.length) break;
  }
  return plan.slice(0, n);
}

// ---- the row of cards: at = where the next arrow goes ------------------------------------------------------------------
export const emptyRow = () => ({ plan: [], at: 0 });
export const addCard = (row, dir, max) => (row.plan.length >= max ? row
  : { plan: [...row.plan.slice(0, row.at), dir, ...row.plan.slice(row.at)], at: row.at + 1 });
/** Takes card i out; the next arrow goes into its place. */
export const takeCard = (row, i) => ({ plan: row.plan.filter((_, k) => k !== i), at: i });
export const toEnd = (row) => ({ ...row, at: row.plan.length });

/** What is wrong with a map, in words; [] when it is good. */
export function routeProblems(puzzle) {
  const { map, rules } = puzzle;
  const bad = [];
  const spots = [map.start, map.goal, ...map.clouds, ...map.things.map((t) => t.at)];
  if (spots.some(([x, y]) => x < 0 || y < 0 || x >= map.cols || y >= map.rows)) bad.push('something lies outside the map');
  if (new Set(spots.map(String)).size !== spots.length) bad.push('two things share a spot');
  for (const { rule: r } of rules) {
    const names = [r.get, r.order, r.last, r.avoid, r.away, r.until?.[1]].flat().filter(Boolean);
    for (const n of names) if (!map.things.some((t) => isOne(t.id, n))) bad.push(`no "${n}" on the map`);
    for (const d of [r.never, r.until?.[0]].filter(Boolean)) if (!DIRS[d]) bad.push(`"${d}" is no arrow`);
  }
  if (bad.length) return bad;
  const best = solve(puzzle);
  if (!best) return [`no way to the castle within ${map.cards} cards`];
  // a rule matters when the shortest way without it breaks it
  for (const r of rules) {
    const loose = { map, rules: rules.filter((x) => x !== r) };
    const way = solve(loose);
    if (way && follow(puzzle, way).ok) bad.push(`the rule "${r.text}" changes nothing: the shortest way keeps it anyway`);
  }
  return bad;
}
