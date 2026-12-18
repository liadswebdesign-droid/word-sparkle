import { describe, it, expect } from 'vitest';
import { createSession, PLAYABLE } from './session.js';
import stagesJson from '../../content/stages.json';
import fixtures from '../games/fixtures.json';

const stages = stagesJson.stages;
const NOON = Date.UTC(2026, 11, 13, 10, 0); // noon in Israel
const memStorage = () => {
  const m = new Map();
  return {
    get: (k, fallback = null) => (m.has(k) ? JSON.parse(m.get(k)) : fallback),
    set: (k, v) => m.set(k, JSON.stringify(v)),
    m,
  };
};
const fakeTimer = (allowed = true) => {
  const t = { allowed, begun: 0, ended: 0 };
  t.canStartNewItem = () => t.allowed;
  t.beginItem = () => t.begun++;
  t.endItem = () => t.ended++;
  return t;
};
const extra = [
  { id: 'x-msg', zone: 1, kind: 'real', game: 'message', from: 'unicorn', text: 'Hi!', stage: 1, words: [] },
  { id: 'x-place', zone: 1, kind: 'real', game: 'hear-pick', say: 'cat', choices: ['cat', 'bat'], answer: 'cat', stage: 1, placement: true },
];
const items = [...fixtures.items, ...extra];
const make = (o = {}) => {
  const storage = o.storage ?? memStorage();
  const timer = o.timer ?? fakeTimer();
  const s = createSession({ items, storage, stages, timer, now: () => NOON });
  return { s, storage, timer };
};
const easy = { correct: true, firstTry: true, hintsUsed: 0, tappedWords: 0, totalWords: 1 };

describe('session pool', () => {
  it('is unplaced until a stage is set, then plays only items at or below her stage', () => {
    const { s } = make();
    expect(s.isPlaced()).toBe(false);
    s.startAt(1);
    expect(s.isPlaced()).toBe(true);
    const pool = s.pool();
    expect(pool.length).toBeGreaterThan(0);
    expect(pool.every((it) => it.stage <= 1)).toBe(true);
    expect(pool.some((it) => it.stage > 1)).toBe(false);
    expect(items.some((it) => it.stage > 1 && PLAYABLE.includes(it.game))).toBe(true); // the filter did something
  });

  it('leaves out placement probes and games this loop does not play (messages, quests)', () => {
    const { s } = make();
    s.startAt(11);
    const ids = s.pool().map((it) => it.id);
    expect(ids).not.toContain('x-msg');
    expect(ids).not.toContain('x-place');
    expect(ids).toContain('fx-joke-bark');
  });
});

describe('session in a map place', () => {
  it('plays the place’s games at her stage, then every game once those hold nothing new there', () => {
    const it1 = (id, game, stage) => ({ id, game, stage, zone: stage, kind: 'real', text: id });
    const bank = [it1('r1', 'riddle', 1), it1('r2', 'riddle', 2), it1('p1', 'read-pick', 1), it1('p2', 'read-pick', 2), it1('p3', 'read-pick', 3)];
    const s = createSession({ items: bank, storage: memStorage(), stages, timer: fakeTimer(), games: ['riddle'], now: () => NOON });
    s.startAt(2);
    expect(s.pool().map((it) => it.id)).toEqual(['r1', 'r2']);
    const n = s.next();
    expect(n.item.id).toBe('r2'); // her own stage first
    s.finish(n.item, easy);
    expect(s.pool().map((it) => it.id)).toEqual(['r1', 'r2', 'p1', 'p2']); // p3 is above her stage
    expect(s.next().item.id).toBe('p2'); // not the easy riddle
  });
});

describe('session record', () => {
  it('records through the learner into the daily history', () => {
    const { s } = make();
    s.startAt(3);
    const { item } = s.next();
    const evt = s.finish(item, easy);
    expect(evt.itemId).toBe(item.id);
    const day = s.history.day(evt.date);
    expect(day.items).toBe(1);
    expect(day.firstTry).toBe(1);
  });

  it('pays no sparkle for a first-try success, a hint or a miss on the first day (only mastery pays: rewards.test.js)', () => {
    const { s, storage } = make();
    s.startAt(3);
    const a = s.next().item;
    expect(s.finish(a, easy).sparkles).toBe(0);
    s.leave();
    const b = s.next().item;
    s.finish(b, { correct: true, firstTry: false, hintsUsed: 1, tappedWords: 0, totalWords: 1 });
    s.leave();
    const c = s.next().item;
    s.finish(c, { correct: false, firstTry: false, hintsUsed: 3, tappedWords: 0, totalWords: 1 });
    expect(storage.get('sparkles', 0)).toBe(0);
  });

  it('pays one sparkle when an item is mastered on its second day, once', () => {
    const storage = memStorage();
    let t = NOON;
    const s = createSession({ items, storage, stages, timer: fakeTimer(), now: () => t });
    s.startAt(3);
    const item = items.find((it) => it.id === 'fx-scr-chip');
    expect(s.finish(item, easy).sparkles).toBe(0);
    t += 86400000;
    expect(s.finish(item, easy).sparkles).toBe(1);
    expect(s.finish(item, easy).sparkles).toBe(0);
    expect(storage.get('sparkles')).toBe(1);
  });

  it('plays a scramble\'s chain right after it', () => {
    const { s } = make();
    s.startAt(3);
    const scr = items.find((it) => it.id === 'fx-scr-chip');
    s.finish(scr, easy);
    s.leave();
    const n = s.next();
    expect(n.item.id).toBe('fx-chain-chip');
    expect(n.reason).toBe('follow-up');
  });
});

describe('session timer', () => {
  it('asks the timer before each item and wraps each item in beginItem / endItem', () => {
    const timer = fakeTimer(true);
    const { s } = make({ timer });
    s.startAt(3);
    expect(s.next().item).toBeTruthy();
    expect(timer.begun).toBe(1);
    s.leave();
    expect(timer.ended).toBe(1);
    s.leave(); // nothing in progress: no second endItem
    expect(timer.ended).toBe(1);
    timer.allowed = false;
    expect(s.next()).toEqual({ stop: 'rest' });
    expect(timer.begun).toBe(1);
  });
});

describe('session level signal', () => {
  it("'down' (a third of a passage tapped) lowers the stage cap by one for the rest of the session", () => {
    const { s } = make();
    s.startAt(3);
    expect(s.cap()).toBe(3);
    const passage = items.find((it) => it.id === 'fx-rp-cake');
    s.finish(passage, { correct: true, firstTry: true, hintsUsed: 0, tappedWords: 1, totalWords: 6 });
    expect(s.cap()).toBe(3); // 1/6 tapped: no change
    s.finish(passage, { correct: true, firstTry: true, hintsUsed: 0, tappedWords: 3, totalWords: 6 });
    expect(s.cap()).toBe(2);
    expect(s.pool().every((it) => it.stage <= 2)).toBe(true);
    expect(s.learner.getStage()).toBe(3); // silent: her stored stage is not changed
    s.finish(items.find((it) => it.id === 'fx-rp-ship'), easy); // a one-word item never re-triggers the old passage
    expect(s.cap()).toBe(2);
  });
});

describe('session level-up', () => {
  const ship = items.find((it) => it.id === 'fx-rp-ship');
  const { stage } = ship;
  const missed = { correct: true, firstTry: false, hintsUsed: 1, tappedWords: 0, totalWords: 1 };
  const today = '2026-12-13';

  it('9 of 10 at her stage level her up once', () => {
    const { s } = make();
    s.startAt(stage);
    const ups = [];
    for (let i = 0; i < 12; i++) {
      const e = s.finish({ ...ship, id: 'lv' + i }, i === 0 ? missed : easy);
      if (e.levelUp) ups.push([i, e.levelUp]);
    }
    expect(ups).toEqual([[9, { from: stage, to: stage + 1 }]]);
    expect(s.learner.getStage()).toBe(stage + 1);
  });

  it('the day shows the stage she ends at, also when the last item moved her', () => {
    const { s } = make();
    s.startAt(stage);
    for (let i = 0; i < 10; i++) s.finish({ ...ship, id: 'lv' + i }, easy);
    expect(s.history.day(today).stage).toBe(stage + 2);
  });

  it('5 misses take her back one stage with no level-up, and the session is not eased twice for it', () => {
    const { s } = make();
    s.startAt(stage);
    for (let i = 0; i < 4; i++) expect(s.finish({ ...ship, id: 'lv' + i }, missed).levelUp).toBeNull();
    // the fifth also has most of its words tapped
    expect(s.finish({ ...ship, id: 'lv4' }, { ...missed, tappedWords: 4, totalWords: 6 }).levelUp).toBeNull();
    expect(s.learner.getStage()).toBe(stage - 1);
    expect(s.cap()).toBe(stage - 1);
    expect(s.history.day(today).stage).toBe(stage - 1);
  });
});

describe('a place and the words that rest', () => {
  it('the other games join in while the place has only words she just played', () => {
    const bank = [['a', 'hear-pick', 'frog'], ['b', 'scramble', 'frog'], ['c', 'riddle', 'a map']].map(([id, game, answer]) => ({ id, game, answer, stage: 1, kind: 'real' }));
    const s = createSession({ items: bank, storage: memStorage(), stages, timer: fakeTimer(), now: () => NOON, games: ['hear-pick', 'scramble'] });
    s.startAt(1);
    expect(s.pool().map((it) => it.id)).toEqual(['a', 'b']);
    s.finish(bank[0], easy);
    expect(s.next().item.id).toBe('c');
  });
  it('typed items of the other games join in while none of its own fits, so she is never left with only tapping', () => {
    const jokes = Array.from({ length: 12 }, (_, i) => ({ id: 'j' + i, game: 'joke', stage: 1, kind: 'meaning' }));
    const typed = [['r', 'riddle', 'a map'], ['s1', 'scramble', 'frog'], ['s2', 'scramble', 'ship']].map(([id, game, answer]) => ({ id, game, answer, stage: 1, kind: 'real' }));
    const s = createSession({ items: [...jokes, ...typed, { id: 'p', game: 'read-pick', text: 'a red hat', stage: 1, kind: 'real' }], storage: memStorage(), stages, timer: fakeTimer(), now: () => NOON, games: ['joke', 'riddle'] });
    s.startAt(1);
    expect(s.pool().map((it) => it.id)).not.toContain('s1'); // it has a riddle of its own
    s.finish(typed[0], { ...easy, typed: true });
    expect(s.pool().map((it) => it.id)).toEqual([...jokes.map((it) => it.id), 'r', 's1', 's2']); // and no other tapping game
  });
});

describe('one-word picture picks', () => {
  const pick = (id, stage, text) => ({ id, stage, zone: stage, text, kind: 'real', game: 'read-pick' });
  const ids = (s) => s.pool().map((it) => it.id);
  const session = (bank, now = () => NOON) => createSession({ items: bank, storage: memStorage(), stages, timer: fakeTimer(), now });

  it('leave the pool from stage 3 up; longer texts and other games stay', () => {
    const s = session([pick('cat', 1, 'cat'), pick('ship', 3, 'Ship!'), pick('red', 3, 'a red ship'), { ...pick('hear', 3), game: 'hear-pick' }]);
    s.startAt(2);
    expect(ids(s)).toEqual(['cat']);
    s.startAt(3);
    expect(ids(s)).toEqual(['red', 'hear']);
  });
  it('come back when due for review, or once more the same day after a hard miss', () => {
    const bank = [pick('cat', 1, 'cat'), pick('dog', 1, 'dog'), pick('red', 3, 'a red ship')];
    let t = NOON;
    const s = session(bank, () => t);
    s.startAt(3);
    s.finish(bank[0], easy); // due tomorrow
    s.finish(bank[1], { correct: false, firstTry: false, hintsUsed: 3 }); // again later today
    expect(ids(s)).toEqual(['dog', 'red']);
    t += 86400000;
    expect(ids(s)).toEqual(['cat', 'dog', 'red']);
  });
  it('stay when there is nothing else', () => {
    const s = session([pick('cat', 1, 'cat'), pick('ship', 3, 'ship')]);
    s.startAt(3);
    expect(ids(s)).toEqual(['cat', 'ship']);
  });
});
