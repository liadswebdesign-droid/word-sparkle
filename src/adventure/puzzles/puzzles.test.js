// The adventure's three logic puzzles, without a screen: the rules one by one, then every variant of the real chapter.
import { describe, expect, it } from 'vitest';
import chapterFile from '../../../content/adventure/chapter1.json';
import { BANDS } from '../bands.js';
import { bestClue, candidates, clueAgainst, cluesProblems, fits, ruledOut } from './clues-logic.js';
import { codeProblems, decode, isRight, placeOf, signAt } from './code-logic.js';
import { addCard, emptyRow, follow, goodStart, onward, routeProblems, solve, takeCard, toEnd } from './route-logic.js';
import { SIGNS, thingOf } from './names.js';
import { pickVariant } from './variant.js';
import { createTyping, isAnswer, press } from '../../components/typing/typing.js';

const spots = chapterFile.scenes.flatMap((s) => s.spots);
const variantsOf = (kind) => BANDS.flatMap((b) => spots.find((s) => s.kind === kind).bands[b].variants.map((v, i) => ({ name: `${kind} ${b} v${i}`, band: b, ...v })));

describe('clues: which tree is it?', () => {
  const trees = [
    { color: 'red', tall: true, on: ['bell'], n: { bug: 1 } },
    { color: 'red', on: ['nest', 'bell'], n: { bug: 2 } },
    { color: 'pink', on: ['kite'], n: { bug: 3 } },
    { color: 'white', tall: true, on: [], n: {} },
  ];
  const all = (rule) => trees.flatMap((_, i) => (fits(trees, i, rule) ? [i] : []));
  it.each([
    [{ color: 'red' }, [0, 1]], [{ tall: true }, [0, 3]], [{ tall: false }, [1, 2]], [{ on: 'bell' }, [0, 1]], [{ end: true }, [0, 3]],
    [{ count: ['bug', 2] }, [1]], [{ count: ['bug', 0] }, [3]], [{ most: 'bug' }, [2]],
    [{ next: { on: 'nest' } }, [0, 2]], [{ left: { on: 'nest' } }, [2]], [{ right: { on: 'nest' } }, [0]],
    [{ before: { on: 'kite' } }, [0, 1]], [{ after: { on: 'nest' } }, [2, 3]], [{ steps: [2, { on: 'nest' }] }, [3]],
    [{ more: ['bug', { on: 'nest' }] }, [2]], [{ less: ['bug', { on: 'nest' }] }, [0, 3]], [{ plus: ['bug', 1, { on: 'nest' }] }, [2]],
    [{ oneMore: ['bug', 'left'] }, [1, 2]], [{ sameSize: { on: 'kite' } }, [1]], [{ sameColor: 'left' }, [1]], [{ sameColor: 'right' }, [0]],
    [{ not: { color: 'red' } }, [2, 3]], [{ any: [{ on: 'kite' }, { on: 'nest' }] }, [1, 2]], [{ one: [{ on: 'bell' }, { on: 'nest' }] }, [0]],
    [[{ color: 'red' }, { tall: true }], [0]],
  ])('%j fits trees %j', (rule, hits) => expect(all(rule)).toEqual(hits));

  it('a clue about "the red tree" is refused when two are red', () => expect(() => all({ more: ['bug', { color: 'red' }] })).toThrow(/one tree/));
  it('finds a set that two trees satisfy, one that none does, and a clue that is not needed', () => {
    const p = (...rules) => ({ trees, clues: rules.map((rule) => ({ text: '?', rule })) });
    expect(cluesProblems(p({ color: 'red' }, { tall: true }))).toEqual([]);
    expect(cluesProblems(p({ color: 'red' }))).not.toEqual([]);
    expect(cluesProblems(p({ color: 'pink' }, { tall: true }))).not.toEqual([]);
    expect(cluesProblems(p({ color: 'red' }, { tall: true }, { on: 'bell' }))).not.toEqual([]);
  });

  it.each(variantsOf('clues').map((v) => [v.name, v]))('%s: one tree, every clue needed, hints that work', (_, v) => {
    expect(v.trees).toHaveLength({ 2: 4, 5: 6, 8: 8 }[v.band]);
    expect(v.clues).toHaveLength({ 2: 2, 5: 3, 8: 4 }[v.band]);
    expect(cluesProblems(v)).toEqual([]);
    const [answer] = candidates(v);
    // the clue that glows after a wrong door really speaks against that tree
    v.trees.forEach((__, i) => { if (i !== answer) expect(fits(v.trees, i, v.clues[clueAgainst(v, i)].rule)).toBe(false); });
    // clue by clue, the hints leave only the answer, and they never mark it
    const marks = v.trees.map(() => false);
    for (let n = 0; n < v.clues.length + 1; n++) {
      const c = bestClue(v, marks);
      if (c < 0) break;
      const out = ruledOut(v, c);
      expect(out).not.toContain(answer);
      out.forEach((i) => { marks[i] = true; });
    }
    expect(marks.filter((m) => !m)).toHaveLength(1);
  });
  it('the answer is not always the same tree', () => {
    for (const b of BANDS) expect(new Set(variantsOf('clues').filter((v) => v.band === b).map((v) => candidates(v)[0])).size).toBeGreaterThan(2);
  });
});

describe('code: the crystal door', () => {
  const key = [['star', 'c'], ['moon', 'a'], ['sun', 't'], ['leaf', 's']];
  const plain = { key, door: ['star', 'moon', 'sun'], answer: 'cat' };
  it('reads the door', () => {
    expect(decode(plain)).toBe('cat');
    expect(decode({ ...plain, rule: { shift: 1 } })).toBe('ats');
    expect(decode({ ...plain, rule: { shift: -1 } })).toBe('?ca');
    expect(decode({ ...plain, rule: { back: true } })).toBe('tac');
    expect(signAt({ ...plain, rule: { back: true } }, 0)).toBe('sun');
    expect(placeOf({ ...plain, rule: { back: true } }, 0)).toBe(2);
    expect(decode({ key: key.slice(1), solved: [{ word: 'cot', signs: ['star', 'fish', 'sun'] }], door: plain.door })).toBe('cat');
    expect(decode({ key: key.slice(1), door: plain.door })).toBe('?at');
  });
  it('takes the word in capitals too', () => {
    expect(isRight(plain, 'CAT')).toBe(true);
    expect(isRight(plain, ' Cat ')).toBe(true);
    expect(isRight(plain, 'cut')).toBe(false);
    const typed = [...'CaT'].reduce((s, ch) => press(s, ch.toLowerCase()), createTyping('cat')); // Keyboard.jsx sends small letters
    expect(isAnswer(typed)).toBe(true);
  });
  it('finds a code that does not work out', () => {
    expect(codeProblems(plain)).toEqual([]);
    expect(codeProblems({ ...plain, door: ['star', 'sun', 'moon'] }).join()).toMatch(/reads "cta"/);
    expect(codeProblems({ ...plain, key: [...key, ['fish', 'c']] }).join()).toMatch(/twice/);
    expect(codeProblems({ ...plain, key: [...key, ['star', 'd']] }).join()).toMatch(/twice/);
    expect(codeProblems({ ...plain, solved: [{ word: 'cat', signs: ['star', 'moon', 'sun'] }] }).join()).toMatch(/stands on the wall/);
    expect(codeProblems({ ...plain, rule: { back: true }, answer: 'tac' }, (w) => w === 'cat').join()).toMatch(/real word/);
  });
  it.each(variantsOf('code').map((v) => [v.name, v]))('%s works out', (_, v) => {
    expect(codeProblems(v)).toEqual([]);
    expect(v.answer.length >= { 2: 4, 5: 5, 8: 6 }[v.band]).toBe(true);
    if (v.band === 5) expect(v.door.some((s) => !v.key.some(([k]) => k === s)), 'a letter is missing on the wall').toBe(true);
    if (v.band === 8) expect(v.rule.shift || v.rule.back).toBeTruthy();
    for (const s of [...v.door, ...v.key.map(([k]) => k)]) expect(SIGNS).toContain(s);
  });
});

describe('route: past the storm clouds', () => {
  // S . b G      S start, G castle, b bat, k kite, # cloud
  // k # . .
  const map = { cols: 4, rows: 2, start: [0, 0], goal: [3, 0], clouds: [[1, 1]], things: [{ id: 'bat', at: [2, 0] }, { id: 'kite', at: [0, 1] }], cards: 9 };
  const P = (...rules) => ({ map, rules: rules.map((rule) => ({ text: '?', rule })) });
  const why = (p, plan) => follow(p, plan).end;
  const R3 = ['right', 'right', 'right'];
  it('follows a plan and says which card failed', () => {
    expect(follow(P(), R3)).toMatchObject({ ok: true, path: [[0, 0], [1, 0], [2, 0], [3, 0]] });
    expect(follow(P(), [...R3, 'up', 'up']).ok).toBe(true); // what comes after the castle does not matter
    expect(why(P(), ['up'])).toMatchObject({ why: 'edge', card: 0 });
    expect(why(P(), ['right', 'down'])).toMatchObject({ why: 'cloud', card: 1 });
    expect(why(P(), ['right'])).toMatchObject({ why: 'short', card: 1 });
  });
  it.each([
    ['avoid', { avoid: 'bat' }, R3, 1],
    ['away', { away: 'bat' }, R3, 0],
    ['get', { get: ['kite'] }, R3, 2],
    ['last', { last: 'kite' }, R3, 2],
    ['never', { never: 'right' }, R3, 0],
    ['until', { until: ['right', 'kite'] }, R3, 0],
    ['noTwice', { noTwice: true }, R3, 1],
    ['once', { once: true }, ['down', 'up', ...R3], 1],
  ])('a way that breaks "%s" does not get in', (_, rule, plan, card) => expect(why(P(rule), plan)).toMatchObject({ why: 'rule', rule: 0, card }));
  it('order: the later thing may not come first, and both are needed', () => {
    const m = { ...map, things: [{ id: 'kite', at: [1, 0] }, { id: 'robot', at: [2, 0] }] };
    const r = (order) => ({ map: m, rules: [{ text: '?', rule: { order } }] });
    expect(follow(r(['kite', 'robot']), R3).ok).toBe(true);
    expect(why(r(['robot', 'kite']), R3)).toMatchObject({ why: 'rule', card: 0 });
  });
  it('several right ways are fine', () => {
    const p = { map: { ...map, clouds: [], things: [] }, rules: [] };
    expect(follow(p, R3).ok).toBe(true);
    expect(follow(p, ['down', 'right', 'right', 'right', 'up']).ok).toBe(true);
  });
  it('the row of cards: one out, the next one into its place', () => {
    let row = ['up', 'left', 'down'].reduce((x, d) => addCard(x, d, 4), emptyRow());
    row = addCard(takeCard(row, 1), 'right', 4);
    expect(row).toEqual({ plan: ['up', 'right', 'down'], at: 2 });
    row = addCard(toEnd(row), 'left', 4);
    expect(addCard(row, 'left', 4)).toBe(row); // full
    expect(row.plan).toEqual(['up', 'right', 'down', 'left']);
  });
  it('a good start is not a step into a dead end and out again', () => {
    const p = { map: { ...map, start: [1, 0], clouds: [], things: [] }, rules: [] };
    expect(goodStart(p, ['right', 'up'])).toEqual(['right']);
    expect(goodStart(p, ['down', 'down'])).toEqual(['down']); // a longer way, but a way
    expect(goodStart(p, ['left', 'left'])).toEqual([]);
  });
  it('finds a map without a way and a rule that changes nothing', () => {
    expect(routeProblems({ ...P({ avoid: 'bat' }), map: { ...map, clouds: [[1, 1], [1, 0]] } }).join()).toMatch(/no way/);
    expect(routeProblems(P({ never: 'left' })).join()).toMatch(/changes nothing/);
    expect(routeProblems(P({ avoid: 'drum' })).join()).toMatch(/no "drum"/);
  });

  it.each(variantsOf('route').map((v) => [v.name, v]))('%s: there is a way, every rule matters, hints lead to the castle', (_, v) => {
    expect(routeProblems(v)).toEqual([]);
    const best = solve(v);
    expect(follow(v, best).ok).toBe(true);
    for (const t of v.map.things) expect(thingOf(t.id)).toBeTruthy();
    // a plan that goes wrong halfway keeps its good beginning, and from there the hints finish it
    const keep = goodStart(v, [...best.slice(0, 3), best[3] === 'up' ? 'down' : 'up', 'up', 'up', 'up']);
    expect(keep.length).toBeGreaterThanOrEqual(3);
    expect(follow(v, onward(v, keep)).ok).toBe(true);
    expect(onward(v, keep).length).toBeLessThanOrEqual(v.map.cards);
  });
});

describe('variants', () => {
  it('a seed picks one, the next play the next one', () => {
    const list = ['a', 'b', 'c', 'd'];
    expect([0, 1, 2, 3, 4, -1].map((n) => pickVariant(list, n))).toEqual(['a', 'b', 'c', 'd', 'a', 'd']);
    expect(list).toContain(pickVariant(list));
  });
  it('every puzzle has four or more per band, all different', () => {
    for (const k of ['clues', 'code', 'route']) for (const b of BANDS) {
      const list = variantsOf(k).filter((v) => v.band === b);
      expect(list.length).toBeGreaterThanOrEqual(4);
      expect(new Set(list.map(({ name, ...v }) => JSON.stringify(v))).size).toBe(list.length);
    }
  });
});
