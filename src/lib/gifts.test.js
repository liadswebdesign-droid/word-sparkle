import { describe, it, expect } from 'vitest';
import { giftable, noteSent, openGift, pieceFor, sentTo, wasOpened } from './gifts.js';
import { SHOP_ITEMS, grant, isOwned, ownedIds } from './shop.js';
import { PHRASES, STICKERS, canRead, phrase, phrasesFor } from './chat.js';
import ids from './live-ids.json';

const memStorage = () => {
  const m = new Map();
  return { get: (k, fallback = null) => (m.has(k) ? JSON.parse(m.get(k)) : fallback), set: (k, v) => m.set(k, JSON.stringify(v)), m };
};

describe('gifts between the twins (T5.2)', () => {
  it('only pieces her sister does not own and that she did not send already', () => {
    const [a, b, c] = SHOP_ITEMS;
    const list = giftable([a.id], [b.id]).map((it) => it.id);
    expect(list).not.toContain(a.id);
    expect(list).not.toContain(b.id);
    expect(list).toContain(c.id);
    expect(giftable(SHOP_ITEMS.map((it) => it.id))).toEqual([]);
  });
  it('remembers what she sent, per sister, once', () => {
    const st = memStorage();
    noteSent(st, 'kA', 'rug-mint');
    noteSent(st, 'kA', 'rug-mint');
    noteSent(st, 'kB', 'beanbag-bun');
    expect(sentTo(st, 'kA')).toEqual(['rug-mint']);
    expect(sentTo(st, 'kB')).toEqual(['beanbag-bun']);
    expect(sentTo(st, 'kC')).toEqual([]);
  });
  it('unwrapping grants the piece once; the same gift again grants nothing', () => {
    const st = memStorage();
    const g = { id: '-Ngift000000000000001', itemId: 'rug-mint' };
    expect(openGift(st, g)).toEqual({ kind: 'furniture', id: 'rug-mint' });
    expect(isOwned(st, 'rug-mint')).toBe(true);
    expect(wasOpened(st, g.id)).toBe(true);
    const before = ownedIds(st);
    expect(openGift(st, g)).toEqual({ already: true });
    expect(ownedIds(st)).toEqual(before);
  });
  it('a piece she already owns turns into another of its kind at that price or less; nothing she owns is lost', () => {
    const st = memStorage();
    grant(st, 'rug-mint');
    const swap = pieceFor(st, 'rug-mint');
    expect(swap.id).not.toBe('rug-mint');
    expect(swap.kind).toBe('furniture');
    expect(swap.price).toBeLessThanOrEqual(3);
    const res = openGift(st, { id: '-Ngift000000000000002', itemId: 'rug-mint' });
    expect(res.id).toBe(swap.id);
    expect(isOwned(st, 'rug-mint') && isOwned(st, swap.id)).toBe(true);
  });
  it('she owns every piece: the box still shows her sister’s piece and nothing changes', () => {
    const st = memStorage();
    for (const it of SHOP_ITEMS) grant(st, it.id);
    expect(openGift(st, { id: '-Ngift000000000000003', itemId: 'rug-mint' })).toEqual({ kind: 'furniture', id: 'rug-mint' });
    expect(ownedIds(st)).toHaveLength(SHOP_ITEMS.length);
  });
  it('an unknown piece is never granted', () => {
    const st = memStorage();
    expect(openGift(st, { id: '-Ngift000000000000004', itemId: 'nope' })).toEqual({ already: true });
    expect(ownedIds(st)).toEqual([]);
  });
});

describe('picture messages (T5.2)', () => {
  it('every phrase the database allows has its words and picture, and nothing else is offered', () => {
    expect(PHRASES.map((p) => p.id).sort()).toEqual([...ids.phrases].sort());
    for (const p of PHRASES) {
      expect(p.text).toBeTruthy();
      expect(Number.isInteger(p.stage)).toBe(true);
      expect(p.picture).toBeTruthy();
    }
    expect(STICKERS.map((s) => s.id).sort()).toEqual([...ids.stickers].sort());
  });
  it('a sender is offered only the phrases at or below her stage; more as she climbs', () => {
    let last = 0;
    for (let stage = 0; stage <= 11; stage++) {
      const mine = phrasesFor(stage);
      expect(mine.every((p) => p.stage <= stage)).toBe(true);
      expect(mine.length).toBeGreaterThanOrEqual(last);
      last = mine.length;
    }
    expect(phrasesFor(11)).toHaveLength(PHRASES.length);
  });
  it('a reader below a phrase’s stage gets it narrated (picture only)', () => {
    const hard = PHRASES.reduce((a, p) => (p.stage > a.stage ? p : a));
    expect(canRead(hard.id, hard.stage)).toBe(true);
    expect(canRead(hard.id, hard.stage - 1)).toBe(false);
    expect(canRead('not-a-phrase', 11)).toBe(false);
    expect(phrase('hi').text).toBe('Hi!');
  });
});
