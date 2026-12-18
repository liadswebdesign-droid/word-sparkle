import { describe, it, expect } from 'vitest';
import { createLearner, REST_ITEMS, REVIEW_OFFSETS } from './learner.js';
import stagesJson from '../../content/stages.json';

const stages = stagesJson.stages;
const memStorage = () => {
  const m = new Map();
  return { get: (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), set: (k, v) => m.set(k, JSON.stringify(v)), m };
};
// noon in Israel on 2026-12-13, plus n days
const NOON = Date.UTC(2026, 11, 13, 10, 0);
const clock = () => {
  let t = NOON;
  return { now: () => t, day: (n) => (t = NOON + n * 86400000), add: (ms) => (t += ms) };
};
const ok = { correct: true, firstTry: true, hintsUsed: 0, kind: 'real', pattern: 'a_e' };
const miss = { correct: true, firstTry: false, hintsUsed: 1, kind: 'real', pattern: 'a_e' };

describe('mastery', () => {
  it('flags itemMastered on the one result that makes an item mastered (first-try success on its 2nd Israel day)', () => {
    const c = clock();
    const L = createLearner({ storage: memStorage(), stages, now: c.now });
    expect(L.record('cake', ok).itemMastered).toBe(false);
    expect(L.record('cake', ok).itemMastered).toBe(false); // same day again
    expect(L.record('cake', miss).itemMastered).toBe(false);
    c.day(1);
    expect(L.record('cake', miss).itemMastered).toBe(false); // a miss never masters
    expect(L.record('cake', ok).itemMastered).toBe(true);
    expect(L.record('cake', ok).itemMastered).toBe(false); // only once
    c.day(2);
    expect(L.record('cake', ok).itemMastered).toBe(false);
  });
  it('needs first-try success on two separate Israel days, not two on the same day', () => {
    const c = clock();
    const L = createLearner({ storage: memStorage(), stages, now: c.now });
    L.record('cake', ok);
    L.record('lake', ok);
    L.record('make', ok);
    expect(L.isMastered('a_e')).toBe(false);
    c.day(1);
    const evt = L.record('cake', ok);
    expect(L.isMastered('a_e')).toBe(true);
    expect(evt.newlyMastered).toEqual(['a_e']);
  });
  it('a success with a hint or after a wrong try does not count', () => {
    const c = clock();
    const L = createLearner({ storage: memStorage(), stages, now: c.now });
    L.record('cake', ok);
    c.day(1);
    L.record('cake', miss);
    L.record('cake', { ...ok, hintsUsed: 1 });
    expect(L.isMastered('a_e')).toBe(false);
    c.day(2);
    L.record('cake', ok);
    expect(L.isMastered('a_e')).toBe(true);
  });
  it('two days apart across Israel midnight count as two days even 2 hours apart', () => {
    let t = Date.UTC(2026, 11, 13, 21, 0); // 23:00 Israel
    const L = createLearner({ storage: memStorage(), stages, now: () => t });
    L.record('cake', ok);
    t += 2 * 3600000; // 01:00 Israel next day
    L.record('cake', ok);
    expect(L.isMastered('a_e')).toBe(true);
  });
  it('wordsMastered counts real and heart items, not nonsense', () => {
    const c = clock();
    const L = createLearner({ storage: memStorage(), stages, now: c.now });
    for (const d of [0, 1]) {
      c.day(d);
      L.record('cat', { ...ok, kind: 'real' });
      L.record('said', { ...ok, kind: 'heart' });
      L.record('blad', { ...ok, kind: 'nonsense' });
    }
    expect(L.wordsMastered()).toBe(2);
  });
});

describe('spaced review at +1, +3, +7 days', () => {
  it('is due on days 1, 3 and 7 after learning, then graduates', () => {
    expect(REVIEW_OFFSETS).toEqual([1, 3, 7]);
    const c = clock();
    const L = createLearner({ storage: memStorage(), stages, now: c.now });
    L.record('cake', ok);
    expect(L.dueDate('cake')).toBe('2026-12-14');
    L.record('cake', ok); // same day again: no change
    expect(L.dueDate('cake')).toBe('2026-12-14');
    c.day(1);
    L.record('cake', ok);
    expect(L.dueDate('cake')).toBe('2026-12-16');
    c.day(3);
    L.record('cake', ok);
    expect(L.dueDate('cake')).toBe('2026-12-20');
    c.day(7);
    L.record('cake', ok);
    expect(L.dueDate('cake')).toBeNull();
  });
  it('a miss restarts the ladder from that day', () => {
    const c = clock();
    const L = createLearner({ storage: memStorage(), stages, now: c.now });
    L.record('cake', ok);
    c.day(1);
    L.record('cake', miss);
    expect(L.dueDate('cake')).toBe('2026-12-15');
  });
  it('nextItem serves a due review before new items', () => {
    const c = clock();
    const L = createLearner({ storage: memStorage(), stages, now: c.now });
    L.record('cake', ok);
    L.record('lake', ok);
    c.day(1);
    const pick = L.nextItem([{ id: 'new1', kind: 'real' }, { id: 'cake', kind: 'real', pattern: 'a_e' }, { id: 'x', kind: 'real' }]);
    expect(pick).toMatchObject({ item: { id: 'cake' }, reason: 'review' });
  });
});

describe('level signal', () => {
  it("'down' when more than a third of the last passage's words were tapped", () => {
    const L = createLearner({ storage: memStorage(), stages, now: () => NOON });
    L.record('p1', { ...ok, tappedWords: 3, totalWords: 9 });
    expect(L.levelSignal()).toBe('stay'); // exactly a third
    L.record('p2', { ...ok, tappedWords: 4, totalWords: 9 });
    expect(L.levelSignal()).toBe('down');
    L.setStage(2);
    expect(L.levelSignal()).toBe('stay');
  });
  it("'up' and advance after 10 items at 90%+ first try", () => {
    const L = createLearner({ storage: memStorage(), stages, now: () => NOON });
    for (let i = 0; i < 9; i++) L.record('w' + i, ok);
    expect(L.levelSignal()).toBe('stay');
    L.record('w9', ok);
    expect(L.levelSignal()).toBe('up');
    expect(L.nextItem([{ id: 'a', kind: 'real' }]).advance).toBe(true);
  });
  it('prefers confidence items when the rolling rate drops under 75%', () => {
    const L = createLearner({ storage: memStorage(), stages, now: () => NOON });
    L.record('known', ok);
    for (let i = 0; i < REST_ITEMS; i++) L.record('hard' + i, { ...miss, correct: true, hintsUsed: 0 });
    const pick = L.nextItem([{ id: 'brandnew', kind: 'real' }, { id: 'known', kind: 'real' }]);
    expect(pick).toMatchObject({ item: { id: 'known' }, reason: 'confidence' });
  });
});

describe('advanceIfReady', () => {
  const at = (stage) => {
    const L = createLearner({ storage: memStorage(), stages, now: () => NOON });
    L.setStage(stage);
    return L;
  };
  /** Records each result of a string at `stage`: 1 = right first try, 0 = a miss. */
  const run = (L, results, stage, extra = {}) => { for (const c of results) L.record('w' + Math.random(), { ...(c === '1' ? ok : miss), ...extra, stage }); };

  it('9 of 10 at her stage -> up one; 10 of 10 -> up two; 8 of 10 -> stays', () => {
    const play = (results) => { const L = at(4); run(L, results, 4); return L.advanceIfReady(); };
    expect(play('1111111110')).toEqual({ from: 4, to: 5 });
    expect(play('1111111111')).toEqual({ from: 4, to: 6 });
    expect(play('1111111100')).toBeNull();
    expect(play('111111111')).toBeNull(); // nine right are not a full window
  });
  it('once per window, and logged for the parent area', () => {
    const L = at(1);
    run(L, '1111111110', 1);
    expect(L.advanceIfReady()).toEqual({ from: 1, to: 2 });
    expect(L.advanceIfReady()).toBeNull();
    run(L, '111111111', 2);
    expect(L.advanceIfReady()).toBeNull();
    run(L, '1', 2);
    expect(L.advanceIfReady()).toEqual({ from: 2, to: 4 });
    expect(L.levelUps()).toEqual([{ date: '2026-12-13', to: 2 }, { date: '2026-12-13', to: 4 }]);
  });
  it('lower-stage reviews do not count toward the window', () => {
    const L = at(2);
    run(L, '111111111111111', 1);
    run(L, '11111', 2);
    expect(L.advanceIfReady()).toBeNull();
    run(L, '11111', 2);
    expect(L.advanceIfReady()).toEqual({ from: 2, to: 4 });
  });
  it('never past the last stage', () => {
    const top = stages.length - 1;
    const L = at(top - 1);
    run(L, '1111111111', top - 1);
    expect(L.advanceIfReady()).toEqual({ from: top - 1, to: top });
    run(L, '1111111111', top);
    expect(L.advanceIfReady()).toBeNull();
    expect(L.getStage()).toBe(top);
  });
  it('5 misses in the window -> back one stage, silently, and only new misses take her back again', () => {
    const L = at(5);
    run(L, '10100', 5);
    run(L, '0', 5);
    expect(L.advanceIfReady()).toBeNull();
    expect(L.getStage()).toBe(5); // four misses
    run(L, '0', 5);
    expect(L.advanceIfReady()).toBeNull(); // nothing to celebrate, nothing to say
    expect(L.getStage()).toBe(4);
    expect(L.levelUps()).toEqual([]);
    run(L, '0000', 4);
    L.advanceIfReady();
    expect(L.getStage()).toBe(4);
    run(L, '0', 4);
    L.advanceIfReady();
    expect(L.getStage()).toBe(3);
  });
  it('6 of 10 stays; never below 0', () => {
    const six = at(5);
    run(six, '1010110110', 5);
    six.advanceIfReady();
    expect(six.getStage()).toBe(5);
    const floor = at(0);
    run(floor, '0000000000', 0);
    expect(floor.advanceIfReady()).toBeNull();
    expect(floor.getStage()).toBe(0);
  });
  it('after a step back a perfect window is worth one stage, until she has moved up once', () => {
    const L = at(6);
    run(L, '00000', 6);
    L.advanceIfReady();
    run(L, '1111111111', 5);
    expect(L.advanceIfReady()).toEqual({ from: 5, to: 6 });
    run(L, '1111111111', 6);
    expect(L.advanceIfReady()).toEqual({ from: 6, to: 8 });
  });
  it('typed items never move her, right or wrong; they still count for mastery and review', () => {
    const typed = { typed: true };
    const good = at(4);
    run(good, '111111111', 4);
    run(good, '1111111111', 4, typed);
    expect(good.advanceIfReady()).toBeNull();
    const poor = at(4);
    run(poor, '111111111', 4);
    run(poor, '0000000000', 4, typed);
    expect(poor.rollingRate()).toBe(1);
    poor.advanceIfReady();
    expect(poor.getStage()).toBe(4);
    poor.record('spell', { ...miss, ...typed, stage: 4 });
    expect(poor.dueDate('spell')).toBe('2026-12-14');
    expect(poor.record('spell', { ...miss, ...typed, stage: 4 }).firstTry).toBe(false); // the second try is not a first try
  });
  it('raiseTo never lowers', () => {
    const L = at(5);
    L.raiseTo(3);
    expect(L.getStage()).toBe(5);
    L.raiseTo(99);
    expect(L.getStage()).toBe(stages.length - 1);
  });
  it('challenge items (probe) stay out of the window and the last passage', () => {
    const L = at(5);
    run(L, '1111111111', 5, { probe: true });
    L.record('p', { ...ok, stage: 5, probe: true, tappedWords: 9, totalWords: 9 });
    expect(L.rollingRate()).toBeNull();
    expect(L.levelSignal()).toBe('stay');
    expect(L.advanceIfReady()).toBeNull();
  });
  it('never two confidence items in a row, so the window keeps filling at her own stage', () => {
    const L = at(5);
    for (const id of ['e1', 'e2', 'e3']) L.record(id, { ...ok, stage: 1 });
    run(L, '00000000', 5); // the three easy ones have rested
    const pool = [...['e1', 'e2', 'e3'].map((id) => ({ id, kind: 'real', stage: 1 })), ...['n1', 'n2'].map((id) => ({ id, kind: 'real', stage: 5 }))];
    const reasons = [];
    for (let i = 0; i < 4; i++) {
      const { item, reason } = L.nextItem(pool);
      reasons.push(reason);
      L.record(item.id, { ...(item.stage === 1 ? ok : miss), pattern: null, stage: item.stage });
    }
    expect(reasons).toEqual(['confidence', 'new', 'confidence', 'new']);
  });
});

describe('a word rests for 8 items', () => {
  const start = (extra) => createLearner({ storage: memStorage(), stages, now: () => NOON, rng: () => 0.5, ...extra });
  const item = (id, game, word, more) => ({ id, game, stage: 0, kind: 'real', ...(game === 'read-pick' ? { text: word } : { answer: word }), ...more });
  const plain = { ...ok, pattern: null };

  it('in every game, while another item fits; then it may come back', () => {
    const L = start();
    const pool = [item('a', 'hear-pick', 'frog'), item('b', 'riddle', 'a frog'), item('c', 'chain', null, { words: ['flag', 'frog'] }), item('old', 'read-pick', 'sun')];
    L.record('old', plain);
    for (let i = 0; i < 8; i++) L.record('y' + i, { ...plain, words: i === 0 ? ['frog'] : [] });
    expect(pool.map(L.wasRecent)).toEqual([true, true, true, false]);
    expect(L.nextItem(pool).item.id).toBe('old'); // she had it before, but its word is another one
    L.record('y8', plain);
    expect(pool.map(L.wasRecent)).toEqual([false, false, false, false]);
    expect(L.nextItem(pool)).toMatchObject({ reason: 'new' });
  });
  it('when nothing else fits it comes anyway', () => {
    const L = start();
    L.record('x', { ...plain, words: ['frog'] });
    expect(L.nextItem([item('a', 'hear-pick', 'frog')]).item.id).toBe('a');
  });
  it('a missed item still comes back soon: it does not wait for its word to rest', () => {
    const L = start();
    L.record('a', { correct: false, firstTry: false, hintsUsed: 3, kind: 'real', words: ['frog'] });
    for (let i = 0; i < 2; i++) L.record('y' + i, plain);
    const pool = [item('n1', 'trap', 'on'), item('a', 'hear-pick', 'frog')];
    expect(L.wasRecent(pool[1])).toBe(true);
    expect(L.nextItem(pool)).toMatchObject({ item: { id: 'a' }, reason: 'requeue' });
  });
  it('only within one day: the words of yesterday are no hurdle for their review', () => {
    const c = clock();
    const L = start({ now: c.now });
    L.record('x', { ...plain, words: ['frog'] });
    c.day(1);
    expect(L.wasRecent(item('a', 'hear-pick', 'frog'))).toBe(false);
  });
  it('a confidence item too: with the few she knows just played, a new one from the nearest easier stage', () => {
    const L = start();
    L.setStage(3);
    L.record('known', plain);
    for (let i = 0; i < 5; i++) L.record('h' + i, { ...miss, pattern: null, stage: 3 });
    const pool = [item('known', 'trap', 'on'), item('far', 'trap', 'it', { stage: 1 }), item('near', 'trap', 'in', { stage: 2 }), item('own', 'trap', 'up', { stage: 3 })];
    expect(L.nextItem(pool)).toMatchObject({ item: { id: 'near' }, reason: 'confidence' });
    // at her first stage there is no easier one: the normal order
    expect(L.nextItem([pool[0], pool[3]])).toMatchObject({ item: { id: 'own' }, reason: 'new' });
  });
});

describe('the order of new items', () => {
  const pool = Array.from({ length: 12 }, (_, i) => ({ id: 'n' + i, kind: 'real', game: 'chain', stage: 0 }));
  const order = (seed, day = 0, storage = memStorage()) => {
    const ids = [];
    for (let i = 0; i < 12; i++) { // a reload before every item
      const L = createLearner({ storage, stages, now: () => NOON + day * 86400000, rng: () => seed });
      const { item } = L.nextItem(pool);
      ids.push(item.id);
      L.record(item.id, { ...ok, pattern: null });
    }
    return ids.join(' ');
  };
  it('is her own, another one each day, and the same again for the same seed', () => {
    expect(order(0.1)).toBe(order(0.1));
    expect(order(0.1)).not.toBe(order(0.2)); // her sister's
    expect(order(0.1)).not.toBe(order(0.1, 1));
    expect(order(0.1)).not.toBe(pool.map((x) => x.id).join(' '));
  });
  it('typing and reading take turns', () => {
    const L = createLearner({ storage: memStorage(), stages, now: () => NOON, rng: () => 0.3 });
    const typed = ['cat', 'dog', 'sun'].map((w, i) => ({ id: w, kind: 'real', stage: 0, game: ['hear-pick', 'scramble', 'trap'][i], answer: w }));
    const read = ['chain', 'joke', 'silly'].map((game, i) => ({ id: 'r' + i, kind: 'real', stage: 0, game, words: [] }));
    const kinds = [];
    for (let i = 0; i < 6; i++) {
      const { item } = L.nextItem([...typed, ...read]);
      kinds.push(typed.includes(item) ? 'T' : 'R');
      L.record(item.id, { ...ok, pattern: null, typed: typed.includes(item) });
    }
    expect(['TRTRTR', 'RTRTRT']).toContain(kinds.join(''));
  });
});

describe('a day with many reviews', () => {
  it('typing and reading take turns, whatever order they were first played in', () => {
    const c = clock();
    const L = createLearner({ storage: memStorage(), stages, now: c.now, rng: () => 0.3 });
    const typed = ['cat', 'dog', 'sun', 'bed', 'pig'].map((w) => ({ id: w, kind: 'real', stage: 0, game: 'hear-pick', answer: w }));
    const read = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, kind: 'real', stage: 0, game: 'joke' }));
    const play = (x) => L.record(x.id, { ...ok, pattern: null, typed: typed.includes(x) });
    [...read, ...typed].forEach(play); // one kind after the other, as the app did before typing
    c.day(1);
    const kinds = [];
    for (let i = 0; i < 10; i++) {
      const n = L.nextItem([...read, ...typed]);
      expect(n.reason).toBe('review');
      kinds.push(typed.includes(n.item) ? 'T' : 'R');
      play(n.item);
    }
    expect(kinds.join('')).toBe('RTRTRTRTRT');
  });
});

describe('at most 3 reading items in a row while a typed one fits', () => {
  const reads = Array.from({ length: 12 }, (_, i) => ({ id: 'r' + i, kind: 'real', stage: 3, game: 'joke' }));
  const words = (list) => list.map((w) => ({ id: w, kind: 'real', stage: 3, game: 'scramble', answer: w }));
  const result = (x, more) => ({ ...ok, pattern: null, stage: x.stage, typed: x.game === 'scramble', words: x.answer ? [x.answer] : [], ...more });
  /** T = typed, R = reading, * = a review, e = an easy one, + = a miss that comes back. */
  const turns = (L, pool, n, more) => {
    let out = '';
    for (let i = 0; i < n; i++) {
      const { item, reason } = L.nextItem(pool);
      out += (item.game === 'scramble' ? 'T' : 'R') + ({ review: '*', confidence: 'e', requeue: '+' }[reason] ?? '') + ' ';
      L.record(item.id, result(item, more));
    }
    return out.trim();
  };
  const day2 = () => { // yesterday she only read; today all of it is due
    const c = clock();
    const L = createLearner({ storage: memStorage(), stages, now: c.now, rng: () => 0.3 });
    L.setStage(3);
    for (const x of reads) L.record(x.id, result(x));
    c.day(1);
    return L;
  };
  it('a new typed item comes between the reviews', () => {
    expect(turns(day2(), [...reads, ...words(['ship', 'frog', 'moon'])], 12)).toBe('T R* R* R* T R* R* R* T R* R* R*');
  });
  it('with no typed item left to fit, the reviews go on', () => {
    expect(turns(day2(), [...reads, ...words(['ship'])], 6)).toBe('T R* R* R* R* R*'); // the word ship still rests
  });
  it('a missed reading item waits for it too; a missed typed item is one', () => {
    const start = () => {
      const L = createLearner({ storage: memStorage(), stages, now: () => NOON, rng: () => 0.3 });
      L.setStage(3);
      return L;
    };
    const hard = { correct: false, firstTry: false, hintsUsed: 3 };
    const read = start();
    read.record('r0', result(reads[0], hard));
    for (const x of reads.slice(1, 3)) read.record(x.id, result(x));
    expect(turns(read, [...reads, ...words(['ship', 'frog'])], 2)).toBe('T R+');
    const spell = start();
    const [ship, frog] = words(['ship', 'frog']);
    spell.record('ship', result(ship, hard));
    for (const x of reads.slice(0, 3)) spell.record(x.id, result(x));
    expect(spell.nextItem([...reads, frog, ship])).toMatchObject({ item: { id: 'ship' }, reason: 'requeue' });
  });
  it('after 5 typed items a reading one comes in the same way, whatever is due', () => {
    const c = clock();
    const L = createLearner({ storage: memStorage(), stages, now: c.now, rng: () => 0.3 });
    L.setStage(3);
    const typed = words(['ship', 'frog', 'moon', 'duck', 'rain', 'cake', 'tree', 'star', 'fish', 'boat', 'milk', 'hand']);
    for (const x of typed) L.record(x.id, result(x)); // yesterday she only typed
    c.day(1);
    expect(turns(L, [...typed, ...reads.slice(0, 2)], 12)).toBe('R T* T* T* T* T* R T* T* T* T* T*');
    expect(L.nextItem(typed).item.game).toBe('scramble'); // with nothing to read, typing goes on
  });
  it('a save from before this rule: no crash, and a typed item comes soon', () => {
    const storage = memStorage();
    createLearner({ storage, stages, now: () => NOON, rng: () => 0.3 }).record('r0', result(reads[0]));
    const save = storage.get('learner');
    storage.set('learner', { ...save, served: ['r1', 'r2', 'r3'].map((id) => ({ id, words: [], date: '2026-12-13' })) });
    const L = createLearner({ storage, stages, now: () => NOON });
    expect(L.nextItem([...reads, ...words(['ship'])]).item.id).toBe('ship');
  });
});

describe('a weak pattern', () => {
  const rhymes = ['big pig', 'fat cat', 'hen pen', 'bug mug', 'wet pet', 'hot pot', 'sad dad', 'fun sun']
    .map((answer, i) => ({ id: 'h' + i, kind: 'real', stage: 0, game: 'hink-pink', answer, pattern: 'rhyme' }));
  const games = (read) => {
    const L = createLearner({ storage: memStorage(), stages, now: () => NOON, rng: () => 0.3 });
    for (const x of rhymes.slice(0, 2)) L.record(x.id, { ...miss, pattern: 'rhyme', typed: true });
    const out = [];
    for (let i = 0; i < 8; i++) {
      const { item, reason } = L.nextItem([...rhymes, ...read]);
      out.push(`${item.game} ${reason}`);
      const typed = item.game === 'hink-pink';
      L.record(item.id, { ...(typed ? miss : ok), pattern: item.pattern ?? null, typed });
    }
    return out;
  };
  it('comes every other item, not twenty in a row', () => {
    const read = Array.from({ length: 8 }, (_, i) => ({ id: 'r' + i, kind: 'real', stage: 0, game: i % 2 ? 'joke' : 'silly' }));
    const out = games(read);
    expect(out.filter((g) => g === 'hink-pink weak')).toHaveLength(4);
    expect(out.some((g, i) => i > 0 && g === 'hink-pink weak' && out[i - 1] === g)).toBe(false);
  });
  it('comes where nothing is typed too', () => {
    const L = createLearner({ storage: memStorage(), stages, now: () => NOON, rng: () => 0.3 });
    for (let i = 0; i < 8; i++) L.record('k' + i, { ...ok, pattern: null }); // she reads well
    for (const id of ['p0', 'p1']) L.record(id, { ...miss, pattern: 'a_e' });
    L.record('j', { ...ok, pattern: null });
    const pool = [{ id: 'j', kind: 'real', stage: 0, game: 'joke' }, { id: 's', kind: 'real', stage: 0, game: 'silly' }, { id: 'p2', kind: 'real', stage: 0, game: 'read-pick', text: 'a red cake', pattern: 'a_e' }];
    expect(L.nextItem(pool)).toMatchObject({ item: { id: 'p2' }, reason: 'weak' });
  });
});

describe('a save from before the 10-item window', () => {
  // the stored shape of that app: up to 20 entries in `recent`, no sinceMove and no steppedBack
  const old = (recent) => {
    const s = memStorage();
    s.set('learner', {
      v: 1, stage: 6, count: 412, lastId: 'z6-a',
      items: { 'z6-a': { kind: 'real', pattern: 'a_e', seen: 2, ok: 2, okDays: ['2026-12-11', '2026-12-12'], mastered: true, learnedOn: '2026-12-11', step: 1, due: '2026-12-14', lastAt: 411 } },
      patterns: { a_e: { okDays: ['2026-12-12'], mastered: false, masteredOn: null, last: [true, true] } }, recent,
      lastPassage: { itemId: 'p', tapped: 0, total: 8, date: '2026-12-12' }, requeue: [], levelUps: [{ date: '2026-12-12', to: 6 }],
    });
    return s;
  };
  const T = (n) => Array(n).fill(true);
  const F = (n) => Array(n).fill(false);
  it('keeps her stage and words, and her rate is the last 10', () => {
    const L = createLearner({ storage: old([...F(10), ...T(8), ...F(2)]), stages, now: () => NOON });
    expect(L.getStage()).toBe(6);
    expect(L.wordsMastered()).toBe(1);
    expect(L.rollingRate()).toBe(0.8);
    expect(L.nextItem([{ id: 'n', kind: 'real', game: 'trap', answer: 'on', stage: 6 }]).item.id).toBe('n'); // no word memory yet
  });
  it('the first item never moves her, up or down: only new items do', () => {
    for (const [recent, result, n, to] of [[T(20), ok, 10, 8], [F(20), miss, 5, 5], [T(9), ok, 10, 8]]) {
      const storage = old(recent);
      const stage = () => createLearner({ storage, stages, now: () => NOON }).getStage();
      for (let i = 1; i <= n; i++) {
        const L = createLearner({ storage, stages, now: () => NOON }); // a reload before every item
        L.record('n' + i, { ...result, stage: 6 });
        L.advanceIfReady();
        expect(stage(), `item ${i}`).toBe(i < n ? 6 : to);
      }
    }
  });
});

describe('hint ladder (BP-D)', () => {
  const L = createLearner({ storage: memStorage(), stages, now: () => NOON });
  const item = { id: 'ship', kind: 'real', graphemes: ['sh', 'i', 'p'], tricky: 'sh' };
  it('1: look again with the tricky grapheme glowing', () => {
    expect(L.hintLadder(item, 1)).toEqual({ step: 1, action: 'look-again', say: "Hmm, let's look again", glow: 'sh', consequence: false });
    expect(L.hintLadder({ ...item, kind: 'meaning' }, 1).consequence).toBe(true);
  });
  it('2: letters light up one by one with their sounds', () => {
    expect(L.hintLadder(item, 2)).toEqual({ step: 2, action: 'sound-out', graphemes: ['sh', 'i', 'p'], say: null });
  });
  it('3: the companion reads it, the child repeats, the item is re-queued', () => {
    expect(L.hintLadder(item, 3)).toMatchObject({ step: 3, action: 'model', childRepeats: true, requeue: true });
    expect(() => L.hintLadder(item, 0)).toThrow(RangeError);
  });
  it('after hint 3 the item comes back later this session and is due next day', () => {
    const c = clock();
    const L2 = createLearner({ storage: memStorage(), stages, now: c.now });
    const pool = [{ id: 'ship', kind: 'real', game: 'hear-pick', answer: 'ship' }, ...['a', 'b', 'c'].map((id) => ({ id, kind: 'real' }))];
    L2.record('ship', { correct: true, firstTry: false, hintsUsed: 3, kind: 'real', typed: true });
    expect(L2.nextItem(pool).item.id).not.toBe('ship'); // not straight away
    L2.record('a', ok);
    L2.record('b', ok);
    expect(L2.nextItem(pool)).toMatchObject({ item: { id: 'ship' }, reason: 'requeue' });
    expect(L2.dueDate('ship')).toBe('2026-12-14');
  });
});

describe('a miss that comes back', () => {
  const hard = { correct: false, firstTry: false, hintsUsed: 3, kind: 'real', typed: true };
  const ship = { id: 'ship', kind: 'real', stage: 0, game: 'hear-pick', answer: 'ship' };
  const pool = [ship, ...[ 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o'].map((id) => ({ id, kind: 'real', stage: 0, game: 'joke' }))];
  /** How many other items came before each return, and how often she missed ship. */
  const gaps = (L, n, missed) => {
    const out = [];
    let since = 0;
    for (let i = 0; i < n; i++) {
      const { item } = L.nextItem(pool);
      if (item.id === 'ship') out.push(since);
      since = item.id === 'ship' ? 0 : since + 1;
      L.record(item.id, item.id === 'ship' ? missed : { ...ok, pattern: null });
    }
    return out;
  };
  it('after 2 other items, and at most twice a day: then it waits for its review', () => {
    const c = clock();
    const L = createLearner({ storage: memStorage(), stages, now: c.now, rng: () => 0.3 });
    L.record('ship', hard);
    expect(gaps(L, 14, hard)).toEqual([2, 2]);
    expect(L.isDue('ship')).toBe(false);
    c.day(1);
    expect(L.isDue('ship')).toBe(true);
    L.record('ship', hard); // a new day, two more
    expect(gaps(L, 10, hard)).toEqual([2, 2]);
  });
  it('a right answer ends it', () => {
    const L = createLearner({ storage: memStorage(), stages, now: () => NOON, rng: () => 0.3 });
    L.record('ship', hard);
    expect(gaps(L, 10, { ...ok, typed: true })).toEqual([2]);
  });
  it('after 3 when it would be the second of its kind in a row', () => {
    const typed = ['frog', 'moon', 'duck'].map((w) => ({ id: w, kind: 'real', stage: 0, game: 'scramble', answer: w }));
    const after = (missed, others) => {
      const L = createLearner({ storage: memStorage(), stages, now: () => NOON, rng: () => 0.3 });
      const play = (x, r) => L.record(x.id, { ...r, pattern: null, typed: x === ship || typed.includes(x) });
      play(missed, hard);
      for (const [n, x] of others.entries()) {
        play(x, ok);
        if (L.nextItem([...pool, ...typed]).item.id === missed.id) return n + 1;
      }
      return null;
    };
    const [joke, a, b, c] = pool.slice(1);
    const [frog, moon, duck] = typed;
    expect(after(ship, [a, b, c])).toBe(2);
    expect(after(ship, [a, frog, b])).toBe(3);
    expect(after(ship, [a, frog, moon])).toBe(3); // one more item, never two
    expect(after(joke, [frog, moon, duck])).toBe(2);
    expect(after(joke, [frog, a, moon])).toBe(3);
  });
  it('the count lives through a reload', () => {
    const storage = memStorage();
    const L = () => createLearner({ storage, stages, now: () => NOON, rng: () => 0.3 });
    for (let i = 0; i < 3; i++) L().record('ship', hard);
    expect(L().isDue('ship')).toBe(false);
  });
});

describe('storage', () => {
  it('state survives a new learner over the same storage', () => {
    const s = memStorage();
    const c = clock();
    createLearner({ storage: s, stages, now: c.now }).record('cake', ok);
    c.day(1);
    const L = createLearner({ storage: s, stages, now: c.now });
    L.record('cake', ok);
    expect(L.isMastered('a_e')).toBe(true);
    expect([...s.m.keys()]).toEqual(['learner']);
  });
  it('rejects a bad storage, kind or stage', () => {
    expect(() => createLearner({ storage: {}, stages })).toThrow(TypeError);
    const L = createLearner({ storage: memStorage(), stages });
    expect(() => L.record('x', { correct: true, kind: 'word' })).toThrow(/kind/);
    expect(() => L.setStage(12)).toThrow(RangeError);
  });
});
