// Live play pieces that need no server: codes, the local state and outbox, the value cleaners and the day merge.
// The rules and the client against a server: tests/rules (npm run test:rules, needs Java for the emulator).
import { describe, expect, it } from 'vitest';
import { ALPHABET, CODE_BITS, familyIdFor, formatCode, newCode, newKidId, normalizeCode, parentKeyFor, randomSymbols, FID_RE, KID_RE } from './live-code.js';
import { createLocal } from './live-local.js';
import { createStore, memoryBackend } from './store.js';
import { cleanNick, cleanRecipe, cleanRecord, cleanRoom, mergeDay } from './live.js';
import { NICK_RE } from './live-schema.js';

describe('family codes', () => {
  it('are 12 symbols of a 32-symbol alphabet: 60 bits', () => {
    expect(ALPHABET).toHaveLength(32);
    expect(new Set(ALPHABET).size).toBe(32);
    expect(CODE_BITS).toBe(60);
    const c = newCode();
    expect(c).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
    expect(new Set(Array.from({ length: 200 }, () => newCode())).size).toBe(200);
  });
  it('use every symbol evenly (low 5 bits of each random byte)', () => {
    // every byte value 0..255 once -> each of the 32 symbols exactly 8 times
    const counts = new Map();
    for (const ch of randomSymbols(256, Uint8Array.from({ length: 256 }, (_, i) => i))) counts.set(ch, (counts.get(ch) || 0) + 1);
    expect(counts.size).toBe(32);
    expect([...counts.values()].every((n) => n === 8)).toBe(true);
  });
  it('forgive typing: case, spaces, dashes, O for 0, I and L for 1', () => {
    expect(normalizeCode(' abcd efgh-jkmn ')).toBe('ABCDEFGHJKMN');
    expect(normalizeCode('OIL2-EFGH-JKMN')).toBe('0112EFGHJKMN');
    expect(normalizeCode('ABCD-EFGH-JKM')).toBeNull();
    expect(normalizeCode('ABCD-EFGH-JKMU')).toBeNull(); // U is not in the alphabet
    expect(formatCode('abcdefghjkmn')).toBe('ABCD-EFGH-JKMN');
  });
  it('map to a stable family id and a family-bound parent key', async () => {
    const fid = await familyIdFor('ABCD-EFGH-JKMN');
    expect(fid).toMatch(FID_RE);
    expect(await familyIdFor('abcd efgh jkmn')).toBe(fid);
    expect(await familyIdFor('ABCD-EFGH-JKMP')).not.toBe(fid);
    expect(await familyIdFor('nope')).toBeNull();
    const pk = await parentKeyFor(fid, 'AAAA-BBBB-CCCC');
    expect(pk).toMatch(/^[0-9a-f]{64}$/);
    expect(await parentKeyFor(await familyIdFor('ABCD-EFGH-JKMP'), 'AAAA-BBBB-CCCC')).not.toBe(pk);
  });
  it('kid ids match the rules', () => {
    for (let i = 0; i < 50; i++) expect(newKidId()).toMatch(KID_RE);
  });
});

describe('local state and outbox', () => {
  it('keeps the joined state and the queue until the server confirms the same record', () => {
    const L = createLocal(createStore(memoryBackend()));
    expect(L.state()).toBeNull();
    L.save({ fid: 'f' + '0'.repeat(32), role: 'kid', code: 'X', kids: { p1: 'k1' } });
    expect(L.joined()).toBe(true);
    expect(L.kidIdOf('p1')).toBe('k1');
    expect(L.profileOfKid('k1')).toBe('p1');
    L.outboxPut('k1', '2026-12-14', { minutes: 1 });
    L.outboxPut('k1', '2026-12-14', { minutes: 2 }); // newer replaces older
    L.outboxDone('k1', '2026-12-14', { minutes: 1 }); // an old confirmation does not drop the newer record
    expect(L.outbox()).toEqual({ 'k1|2026-12-14': { minutes: 2 } });
    L.outboxDone('k1', '2026-12-14', { minutes: 2 });
    expect(L.outbox()).toEqual({});
    L.clear();
    expect(L.joined()).toBe(false);
  });
});

describe('what the client sends', () => {
  it('nicknames are made rule-safe', () => {
    expect(cleanNick('Star!!')).toBe('Star');
    expect(cleanNick('  mia   rose ')).toBe('mia rose');
    expect(cleanNick('123')).toBe('Friend');
    expect(cleanNick('😀')).toBe('Friend');
    expect(cleanNick('Abcdefghijklmnop')).toBe('Abcdefghijkl');
    for (const n of ['Star', 'mia rose', 'Friend', "Jo-Ann O'Neil".slice(0, 12)]) expect(cleanNick(n)).toMatch(NICK_RE);
  });
  it('a recipe keeps only known parts; an unknown pet is dropped', () => {
    expect(cleanRecipe({ v: 2, skin: 'green', pet: 'tiger', extra: 1 })).toEqual({ v: 2, skin: expect.any(String), hair: expect.any(String), hairColor: expect.any(String), outfit: expect.any(String), face: expect.any(String) });
    expect(cleanRecipe({ v: 2, pet: 'dragon' }).pet).toBe('dragon');
  });
  it('a room keeps only {id, x, y, flip, uid?, z?}', () => {
    const r = cleanRoom(null);
    expect(r.items.length).toBeGreaterThan(0);
    for (const it of r.items) for (const k of Object.keys(it)) expect(['id', 'x', 'y', 'flip', 'uid', 'z']).toContain(k);
  });
  it('a room carries her seat only when it names a sittable piece in it', () => {
    expect(cleanRoom(null).seat).toBeUndefined(); // standing: no field at all
    const items = [{ uid: 'i1', id: 'rug', x: 1300, y: 575, flip: false }, { uid: 'i2', id: 'bed', x: 1700, y: 545, flip: false }, { uid: 'i3', id: 'plant', x: 1100, y: 500, flip: false }];
    expect(cleanRoom({ v: 2, bg: 'bedroom', items, seat: 'i2' }).seat).toBe('i2');
    expect(cleanRoom({ v: 2, bg: 'bedroom', items, seat: 'i3' }).seat).toBeUndefined(); // a plant is no seat
    expect(cleanRoom({ v: 2, bg: 'bedroom', items, seat: 'i9' }).seat).toBeUndefined(); // no such piece
  });
  it('a daily record keeps only rule fields and ranges', () => {
    const out = cleanRecord('2026-12-14', { date: 'x', stage: 3, wordsMastered: 4, minutes: 12.3456, items: 5, firstTry: 4, hints: 1, realAcc: null, nonsenseAcc: 0.5, hardest: ['a-b', 'two words', 'c'], counts: {}, note: 'x' });
    expect(out).toEqual({ date: '2026-12-14', stage: 3, wordsMastered: 4, minutes: 12.35, items: 5, firstTry: 4, hints: 1, nonsenseAcc: 0.5, hardest: ['a-b', 'c'] });
  });
  it('merges two devices’ copies of a day', () => {
    const m = mergeDay({
      u1: { date: 'd', stage: 2, wordsMastered: 9, minutes: 10, items: 10, firstTry: 8, hints: 1, realAcc: 0.8, hardest: ['a'] },
      u2: { date: 'd', stage: 3, wordsMastered: 11, minutes: 5, items: 30, firstTry: 30, hints: 0, realAcc: 1, hardest: ['a', 'b'] },
    });
    expect(m).toEqual({ date: 'd', stage: 3, wordsMastered: 11, minutes: 15, items: 40, firstTry: 38, hints: 1, realAcc: 0.95, nonsenseAcc: null, hardest: ['a', 'b'], devices: 2 });
    expect(mergeDay({})).toBeNull();
  });
});
