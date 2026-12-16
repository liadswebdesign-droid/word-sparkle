import { describe, it, expect } from 'vitest';
import { createSession } from './session.js';
import { buy, getSparkles, masteredWords, onItemResult, onQuestDone, onRoundDone, playedDays, ROUNDS_PAID, spend, wordOf } from './rewards.js';
import { SHOP_ITEMS, grant, isOwned, ownedIds, pickGift } from './shop.js';
import { ACTIONS, SPELL_WORDS, actionOf, knownSpells } from './spells.js';
import stagesJson from '../../content/stages.json';
import fixtures from '../games/fixtures.json';

const stages = stagesJson.stages;
const NOON = Date.UTC(2026, 11, 13, 10, 0);
const DAY = 86400000;
const memStorage = () => {
  const m = new Map();
  return { get: (k, fallback = null) => (m.has(k) ? JSON.parse(m.get(k)) : fallback), set: (k, v) => m.set(k, JSON.stringify(v)), m };
};
const timer = { canStartNewItem: () => true, beginItem() {}, endItem() {} };
const items = fixtures.items;
const easy = { correct: true, firstTry: true, hintsUsed: 0, tappedWords: 0, totalWords: 1 };
const withHint = { correct: true, firstTry: false, hintsUsed: 1, tappedWords: 0, totalWords: 1 };
const wrong = { correct: false, firstTry: false, hintsUsed: 3, tappedWords: 0, totalWords: 1 };
const quest = (id, zone = 1, reward = 3) => ({ id, zone, game: 'quest', reward, steps: [] });

function world() {
  const storage = memStorage();
  let t = NOON;
  const s = createSession({ items, storage, stages, timer, now: () => t });
  s.startAt(3);
  return { s, storage, day: (n) => { t = NOON + n * DAY; }, advance: (ms) => { t += ms; } };
}
const item = items.find((it) => it.id === 'fx-scr-chip');

describe('the sparkle rule: no reward path from taps or time', () => {
  it('a result that is not a newly mastered item pays nothing, whatever else it says', () => {
    const storage = memStorage();
    for (const evt of [undefined, null, {}, { firstTry: true }, { correct: true, firstTry: true, hintsUsed: 0 }, { itemMastered: false, firstTry: true }, { itemMastered: 'yes' }, { itemMastered: 1 }]) {
      expect(onItemResult(storage, evt)).toEqual({ sparkles: 0 });
    }
    expect(getSparkles(storage)).toBe(0);
    expect(storage.m.size).toBe(0); // nothing was even written
  });

  it('many correct tries, hints and misses over many items pay 0 on day one', () => {
    const { s, storage } = world();
    let paid = 0;
    for (let i = 0; i < 40; i++) {
      const it = items.filter((x) => x.stage <= 3 && ['read-pick', 'hear-pick', 'scramble', 'trap', 'chain'].includes(x.game))[i % 6];
      paid += s.finish(it, [easy, withHint, wrong][i % 3]).sparkles;
    }
    expect(paid).toBe(0);
    expect(getSparkles(storage)).toBe(0);
  });

  it('repeating the same successes all day never pays (the 2nd success is the same Israel day)', () => {
    const { s, storage, advance } = world();
    for (let i = 0; i < 25; i++) {
      advance(60_000); // a minute at a time, still the same Israel day
      expect(s.finish(item, easy).sparkles).toBe(0);
    }
    expect(getSparkles(storage)).toBe(0);
  });

  it('a hint or a wrong try on day two does not master the item, and nothing is paid', () => {
    const { s, storage, day } = world();
    s.finish(item, easy);
    day(1);
    expect(s.finish(item, withHint).sparkles).toBe(0);
    expect(s.finish(item, wrong).sparkles).toBe(0);
    expect(getSparkles(storage)).toBe(0);
  });

  it('time alone pays nothing: days pass, minutes are logged, the app is "opened" again and again', () => {
    const { s, storage, day } = world();
    s.finish(item, easy);
    for (let d = 1; d <= 30; d++) {
      day(d);
      s.history.addMinutes(25);
      playedDays(storage);
      masteredWords(storage, items);
      knownSpells(storage, items);
    }
    expect(getSparkles(storage)).toBe(0);
  });

  it('mastery on the 2nd day pays exactly one sparkle, once, however often she repeats it', () => {
    const { s, storage, day } = world();
    expect(s.finish(item, easy).sparkles).toBe(0);
    day(1);
    expect(s.finish(item, easy).sparkles).toBe(1);
    expect(s.finish(item, easy).sparkles).toBe(0);
    day(2);
    expect(s.finish(item, easy).sparkles).toBe(0);
    day(9);
    expect(s.finish(item, easy).sparkles).toBe(0);
    expect(getSparkles(storage)).toBe(1);
  });

  it('a finished quest pays only the first time; re-finishing, even many times, pays 0 and gives no gift', () => {
    const storage = memStorage();
    const q = quest('q-a', 1, 3);
    const first = onQuestDone(storage, q);
    expect(first.firstTime).toBe(true);
    expect(first.sparkles).toBe(3);
    for (let i = 0; i < 10; i++) expect(onQuestDone(storage, q)).toEqual({ sparkles: 0, gift: null, firstTime: false });
    expect(getSparkles(storage)).toBe(3);
  });

  it('a finished word-game round pays 1, three times a day at most, and only the day and the count are kept', () => {
    const storage = memStorage();
    const paid = Array.from({ length: 6 }, (_, i) => onRoundDone(storage, NOON + i * 60_000).sparkles);
    expect(paid).toEqual([1, 1, 1, 0, 0, 0]);
    expect(getSparkles(storage)).toBe(ROUNDS_PAID);
    expect([...storage.m.keys()].sort()).toEqual(['rounds-paid', 'sparkles']);
    expect(storage.get('rounds-paid')).toEqual({ day: '2026-12-13', n: 3 });
    expect(onRoundDone(storage, NOON + DAY).sparkles).toBe(1); // a new Israel day
    expect(storage.get('rounds-paid')).toEqual({ day: '2026-12-14', n: 1 });
  });

  it('the shop and the garden read state but never add sparkles', () => {
    const storage = memStorage();
    grant(storage, 'rug-mint');
    pickGift(storage, 1);
    ownedIds(storage);
    expect(getSparkles(storage)).toBe(0);
  });
});

describe('spending is cosmetics only and the balance never drops below 0', () => {
  it('spend refuses more than she has, negatives and junk, and changes nothing', () => {
    const storage = memStorage();
    onQuestDone(storage, quest('q', 0, 3));
    expect(spend(storage, 4)).toBe(false);
    expect(spend(storage, -1)).toBe(false);
    expect(spend(storage, NaN)).toBe(false);
    expect(getSparkles(storage)).toBe(3);
    expect(spend(storage, 3)).toBe(true);
    expect(getSparkles(storage)).toBe(0);
    expect(spend(storage, 1)).toBe(false);
    expect(getSparkles(storage)).toBe(0);
  });

  it('buy: too few sparkles buys nothing; enough buys it once and keeps it; never charged twice', () => {
    const storage = memStorage();
    const bakery = SHOP_ITEMS.find((i) => i.id === 'bakery');
    expect(buy(storage, 'bakery')).toEqual({ ok: false, reason: 'short' });
    expect(isOwned(storage, 'bakery')).toBe(false);
    storage.set('sparkles', bakery.price + 2);
    expect(buy(storage, 'bakery')).toEqual({ ok: true });
    expect(getSparkles(storage)).toBe(2);
    expect(buy(storage, 'bakery')).toEqual({ ok: false, reason: 'owned' });
    expect(getSparkles(storage)).toBe(2);
    expect(buy(storage, 'nope')).toEqual({ ok: false, reason: 'unknown' });
    expect(storage.get('shop-owned')).toEqual(['bakery']); // ids only
  });

  it('every price is a whole number of at least 1, and a basic is never in the shop', () => {
    for (const it of SHOP_ITEMS) {
      expect(Number.isInteger(it.price) && it.price >= 1).toBe(true);
      expect(['bed', 'rug', 'plant', 'nightlight', 'bedroom']).not.toContain(it.id);
    }
  });
});

describe('the surprise gift', () => {
  it('is always new to her, themed to the quest zone first, kept at once, and null when she has everything', () => {
    const storage = memStorage();
    const g1 = onQuestDone(storage, quest('q1', 1)).gift;
    expect(g1.kind).toBe('furniture');
    expect(SHOP_ITEMS.find((i) => i.id === g1.id).zone).toBe(1);
    expect(isOwned(storage, g1.id)).toBe(true);
    const seen = new Set([g1.id]);
    for (let i = 2; i <= 80; i++) {
      const r = onQuestDone(storage, quest(`q${i}`, i % 6));
      if (!r.gift) break;
      expect(seen.has(r.gift.id)).toBe(false);
      seen.add(r.gift.id);
    }
    const giftable = SHOP_ITEMS.filter((i) => i.kind === 'furniture' || i.kind === 'wear');
    expect(seen.size).toBe(giftable.length);
    expect(onQuestDone(storage, quest('last', 2)).gift).toBeNull();
    expect(onQuestDone(storage, quest('last', 2)).gift).toBeNull();
  });

  it('skips what she already bought', () => {
    const storage = memStorage();
    storage.set('sparkles', 50);
    buy(storage, 'rug-mint');
    const ids = [onQuestDone(storage, quest('a', 1)).gift.id, onQuestDone(storage, quest('b', 1)).gift.id];
    expect(ids).not.toContain('rug-mint');
  });
});

describe('words she can read and the spells they cast', () => {
  it('only mastered single words that are real appear', () => {
    const { s, storage, day } = world();
    const word = items.find((it) => wordOf(it));
    s.finish(word, easy);
    expect(masteredWords(storage, items)).toEqual([]); // not yet
    day(1);
    s.finish(word, easy);
    expect(masteredWords(storage, items).map((m) => m.id)).toEqual([word.id]);
    expect(wordOf({ game: 'read-pick', kind: 'nonsense', text: 'blad' })).toBeNull();
    expect(wordOf({ game: 'hear-pick', kind: 'real', text: 'm', answer: 'm', pattern: 'letter:m' })).toBeNull();
    expect(wordOf({ game: 'hear-pick', kind: 'real', say: 'sit', choices: ['sit', 'sat'], answer: 'sit' })).toBe('sit');
    expect(wordOf({ game: 'read-pick', kind: 'real', text: 'a big pig' })).toBeNull();
    expect(wordOf({ game: 'scramble', kind: 'real', answer: 'Cat' })).toBe('cat');
  });

  it('only a mastered word with an action is a spell', () => {
    expect(actionOf('jumped')).toBe('jump');
    expect(actionOf('Nap')).toBe('nap');
    expect(actionOf('cat')).toBeNull();
    for (const a of Object.values(SPELL_WORDS)) expect(ACTIONS[a]).toBeTruthy();
    const storage = memStorage();
    storage.set('learner', { v: 1, items: { a: { mastered: true }, b: { mastered: false }, c: { mastered: true } } });
    const list = [
      { id: 'a', game: 'read-pick', kind: 'real', text: 'jump' },
      { id: 'b', game: 'read-pick', kind: 'real', text: 'hop' },
      { id: 'c', game: 'read-pick', kind: 'real', text: 'cat' },
    ];
    expect(knownSpells(storage, list)).toEqual([{ word: 'jump', action: 'jump' }]);
  });

  it('played days only ever grow: a skipped day leaves no mark', () => {
    const { s, storage, day } = world();
    s.finish(item, easy);
    day(3);
    s.finish(item, easy);
    day(10);
    expect(playedDays(storage)).toHaveLength(2);
    expect(playedDays(storage)[1].slice(8)).toBe('16'); // 13 Dec + 3
  });
});
