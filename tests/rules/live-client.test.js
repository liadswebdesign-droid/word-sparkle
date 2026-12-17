// lib/live.js against the emulators (npm run test:rules): several clients in one process, each with its own Firebase
// app (= its own anonymous uid) and its own local store, like separate tablets.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { createLive } from '../../src/lib/live.js';
import { createLocal } from '../../src/lib/live-local.js';
import { createStore, memoryBackend } from '../../src/lib/store.js';
import { newCode } from '../../src/lib/live-code.js';
import { joinMatch } from '../../src/lib/live-match.js';
import { PLAY_GAMES } from '../../src/play/index.js';
import data from '../../src/gen/play.json';

const PROJECT = 'demo-word-sparkle';
const config = { apiKey: 'demo-key', projectId: PROJECT, authDomain: `${PROJECT}.firebaseapp.com`, databaseURL: `https://${PROJECT}-default-rtdb.firebaseio.com` };
const emulator = { host: '127.0.0.1', dbPort: 9000, authPort: 9099 };
// The app's namespace on the emulator. rules-unit-testing defaults to a namespace named after the project, so this
// file loads the rules into the app's namespace itself and points admin writes at it.
const NS_URL = `http://127.0.0.1:9000/?ns=${PROJECT}-default-rtdb`;
const RULES = readFileSync(fileURLToPath(new URL('../../database.rules.json', import.meta.url)), 'utf8');
const recipe = { v: 2, skin: 'caramel', hair: 'wavy', hairColor: 'chocolate', outfit: 'popstar', face: 'happy' };
const DAY = 24 * 60 * 60 * 1000;
let n = 0;
const device = () => {
  const st = createStore(memoryBackend());
  return createLive({ config, emulator, local: createLocal(st), appName: `device-${++n}-${Date.now()}` });
};
const until = async (fn, ms = 5000) => {
  const t0 = Date.now();
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() - t0 > ms) throw new Error('until: timed out');
    await new Promise((r) => setTimeout(r, 20));
  }
};
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
/** Resolves with the first value a subscribe function delivers that passes `pred` (callbacks may fire synchronously). */
const first = (subscribe, pred = () => true) =>
  new Promise((res) => {
    let done = false;
    let off = null;
    off = subscribe((...args) => {
      if (done || !pred(...args)) return;
      done = true;
      res(args.length > 1 && args[1] ? args[1] : args[0]);
      if (off) off();
    });
    if (done) off();
  });

let env;
let P; let A; let B;
let codes;
let KA; let KB;

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: PROJECT, database: { rules: RULES } });
  const put = await fetch(`http://127.0.0.1:9000/.settings/rules.json?ns=${PROJECT}-default-rtdb`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: RULES });
  expect(put.ok).toBe(true);
  await env.withSecurityRulesDisabled((ctx) => ctx.database(NS_URL).ref().set(null));
  P = device();
  A = device();
  B = device();
});
afterAll(async () => env?.cleanup());

describe('lib/live.js on the emulator', () => {
  it('a parent creates the family; kid devices join with the code; wrong codes are refused', async () => {
    codes = await P.createFamily({ role: 'parent' });
    expect(codes.familyCode).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
    expect(P.status()).toMatchObject({ joined: true, role: 'parent' });
    expect(await A.joinFamily(codes.familyCode.toLowerCase().replace(/-/g, ' '))).toEqual({ ok: true, role: 'kid' });
    expect(await B.joinFamily(codes.familyCode)).toEqual({ ok: true, role: 'kid' });
    const X = device();
    expect(await X.joinFamily(newCode())).toEqual({ ok: false, reason: 'wrong-code' });
    expect(await X.joinFamily('abc')).toEqual({ ok: false, reason: 'bad-code' });
    expect(await X.joinFamily(codes.familyCode, { parentCode: newCode() })).toEqual({ ok: false, reason: 'wrong-parent-code' });
    expect(X.status().joined).toBe(false);
    const P2 = device();
    expect(await P2.joinFamily(codes.familyCode, { parentCode: codes.parentCode })).toEqual({ ok: true, role: 'parent' });
  });

  it('new devices signing in and joining back to back: a right code is never refused', async () => {
    // Before live.js held the connection back until the sign-in, about one in three of these was refused as 'wrong-code'.
    const refused = [];
    for (let i = 0; i < 40; i++) if (!(await device().joinFamily(codes.familyCode)).ok) refused.push(i);
    expect(refused).toEqual([]);
  });

  it('publishes each girl; everyone sees nicknames and looks', async () => {
    KA = await A.publishKid({ profileId: 'pA', nick: 'Star!!', recipe });
    KB = await B.publishKid({ profileId: 'pB', nick: 'Moon', recipe: { ...recipe, outfit: 'witch', pet: 'dragon' } });
    const seen = await first((cb) => A.kids.subscribe(cb), (k) => k && k[KB]);
    expect(seen[KA].nick).toBe('Star');
    expect(seen[KB]).toMatchObject({ nick: 'Moon', recipe: { outfit: 'witch', pet: 'dragon' } });
    await expect(P.publishKid({ profileId: 'pX', nick: 'X', recipe })).rejects.toThrow(/parent device/);
  });

  it('presence: each sees the other move in well under 0.5 s; leaving removes her', async () => {
    const seenByB = [];
    const offB = B.presence.subscribe(KA, (p) => p[KA] && seenByB.push({ x: p[KA].x, at: performance.now() }));
    await A.presence.enter(KA, { kidId: KA, x: 100, y: 560, expr: 'happy', recipe });
    await expect(B.presence.enter(KA, { kidId: KB, x: 900, y: 560, expr: 'happy', recipe })).rejects.toThrow(); // knock first
    await B.knocks.knock(KA, KB);
    await A.knocks.answer(KA, KB, 'in');
    await B.presence.enter(KA, { kidId: KB, x: 900, y: 560, expr: 'happy', recipe });
    const seenByA = [];
    const offA = A.presence.subscribe(KA, (p) => p[KB] && seenByA.push({ x: p[KB].x, at: performance.now() }));
    await until(() => seenByB.some((s) => s.x === 100) && seenByA.some((s) => s.x === 900));
    const lat = [];
    for (let i = 1; i <= 15; i++) {
      for (const [who, list, kid] of [[A, seenByB, KA], [B, seenByA, KB]]) {
        const x = 100 + i * 37 + (kid === KB ? 1 : 0);
        await new Promise((r) => setTimeout(r, 60)); // past the move throttle, like a walking step
        const t0 = performance.now();
        who.presence.move({ x });
        const hit = await until(() => list.find((s) => s.x === x));
        lat.push(hit.at - t0);
      }
    }
    console.log(`presence latency (ms) over ${lat.length} moves: median ${median(lat).toFixed(1)}, max ${Math.max(...lat).toFixed(1)}`);
    expect(Math.max(...lat)).toBeLessThan(500);
    // A's line drops (tablet closed): the server runs her onDisconnect and B sees her gone.
    const t0 = performance.now();
    let goneAt = 0;
    const offGone = B.presence.subscribe(KA, (p) => { if (!p[KA] && !goneAt) goneAt = performance.now(); });
    A.goOffline();
    await until(() => goneAt);
    console.log(`presence removed after disconnect in ${(goneAt - t0).toFixed(0)} ms`);
    offGone();
    // Back online: she is put back without the game doing anything.
    A.goOnline();
    await first((cb) => B.presence.subscribe(KA, cb), (p) => !!p[KA]);
    await A.presence.leave();
    await first((cb) => B.presence.subscribe(KA, cb), (p) => !p[KA]);
    offA();
    offB();
    await B.presence.leave();
    await B.knocks.end(KA, KB);
  });

  it('knocks: the host sees the knock, "not now" reaches the guest, a dropped line takes the knock away, the host ends a visit', async () => {
    const atDoor = [];
    const offDoor = A.knocks.subscribe(KA, (k) => atDoor.push(k));
    await B.knocks.knock(KA, KB);
    await until(() => atDoor.some((k) => k[KB] && !k[KB].ans));
    await A.knocks.answer(KA, KB, 'no');
    expect(await first((cb) => B.knocks.watch(KA, KB, cb), (v) => v?.ans === 'no')).toMatchObject({ ans: 'no' });
    await B.knocks.end(KA, KB);
    await until(() => atDoor.at(-1)[KB] === undefined);
    // a knock that is never answered: her tablet closes, the server removes it
    await B.knocks.knock(KA, KB);
    await until(() => atDoor.at(-1)[KB]);
    B.goOffline();
    await until(() => atDoor.at(-1)[KB] === undefined);
    B.goOnline();
    // let in, then the host ends the visit: the pass and the guest both go, and the guest cannot come back in
    await B.knocks.knock(KA, KB);
    await A.knocks.answer(KA, KB, 'in');
    await B.presence.enter(KA, { kidId: KB, x: 700, y: 560, expr: 'happy', recipe, seat: null, hop: 1 });
    await first((cb) => A.presence.subscribe(KA, cb), (p) => p[KB]?.hop === 1);
    await A.knocks.end(KA, KB);
    await first((cb) => A.presence.subscribe(KA, cb), (p) => !p[KB]);
    expect(await first((cb) => B.knocks.watch(KA, KB, cb), (v) => v === null)).toBe(null);
    await B.presence.leave();
    offDoor();
  });

  it('the line goes the moment she leaves a room, ends a visit or ends a game: nothing is left behind', async () => {
    // Each call is not awaited and the line goes at once, as when a tablet is put away. Removes go before the onDisconnect
    // cancels: in the other order the emulator lost the remove in 8 of 12 tries (a knock left behind keeps her pass).
    const cut = (c, call) => {
      const pending = call();
      c.goOffline();
      return pending;
    };
    const back = async (c, pending) => {
      c.goOnline();
      await until(() => c.status().connected);
      await pending; // a write the server had not answered before the line went is sent again, and answered now
    };
    const atDoor = [];
    const room = [];
    const game = [];
    const offs = [A.knocks.subscribe(KA, (k) => atDoor.push(k)), A.presence.subscribe(KA, (p) => room.push(p)), B.matches.watch(KA, KB, (m) => game.push(m))];
    try {
      for (let round = 0; round < 3; round++) {
        await B.knocks.knock(KA, KB);
        await A.knocks.answer(KA, KB, 'in');
        await until(() => atDoor.at(-1)?.[KB]?.ans === 'in');
        await B.presence.enter(KA, { kidId: KB, x: 700, y: 560, expr: 'happy', recipe });
        await until(() => room.at(-1)?.[KB]);
        let pending = cut(B, () => B.presence.leave());
        await until(() => !room.at(-1)[KB], 3000);
        await back(B, pending);
        pending = cut(B, () => B.knocks.end(KA, KB));
        await until(() => !atDoor.at(-1)[KB], 3000);
        await back(B, pending);
        await A.matches.ask(KA, KB, 'rhyme');
        await B.matches.answer(KA, KB, 'in');
        await until(() => game.at(-1)?.ans === 'in');
        pending = cut(A, () => A.matches.end(KA, KB));
        await until(() => game.at(-1) === null, 3000);
        await back(A, pending);
      }
    } finally {
      A.goOnline();
      B.goOnline();
      offs.forEach((off) => off());
    }
  });

  it('owned pieces: published with the girl and on their own, read by the sister', async () => {
    await A.publishOwned(KA, ['rug-mint', 'not-a-piece']);
    const k = await first((cb) => B.kids.subscribe(cb), (v) => v?.[KA]?.owned?.length === 1);
    expect(k[KA].owned).toEqual(['rug-mint']);
    await A.publishKid({ profileId: 'pA', nick: 'Star', recipe, kidId: KA }); // no owned given: the list stays
    const k2 = await first((cb) => B.kids.subscribe(cb), (v) => v?.[KA]?.nick === 'Star');
    expect(k2[KA].owned).toEqual(['rug-mint']);
  });

  it('progress: queued while offline, sent when back; the parent reads it, a kid device cannot', async () => {
    A.goOffline();
    await until(() => !A.status().connected);
    await A.progress.push(KA, '2026-12-13', { date: '2026-12-13', stage: 2, wordsMastered: 9, minutes: 12.345, items: 20, firstTry: 15, hints: 3, realAcc: 0.8, nonsenseAcc: null, hardest: ['msg-z0-1-unicorn', 'bad id!'] });
    expect(A.progress.pending()).toBe(1);
    A.goOnline();
    await until(() => A.progress.pending() === 0);
    const all = await first((cb) => P.progress.readAll(cb), (v, err) => err || (v && v[KA]));
    expect(all[KA]['2026-12-13']).toMatchObject({ stage: 2, minutes: 12.35, items: 20, hardest: ['msg-z0-1-unicorn'], devices: 1 });
    const denied = await first((cb) => B.progress.readAll(cb), (v, err) => !!err);
    expect(String(denied)).toMatch(/permission/i);
  });

  it('the same girl on a second device: both copies of a day are kept and the parent sees the sum', async () => {
    const A2 = device();
    expect((await A2.joinFamily(codes.familyCode)).ok).toBe(true);
    expect(await A2.publishKid({ profileId: 'pA-tablet2', nick: 'Star', recipe, kidId: KA })).toBe(KA);
    await A2.progress.push(KA, '2026-12-13', { date: '2026-12-13', stage: 3, wordsMastered: 11, minutes: 5, items: 6, firstTry: 6, hints: 0, realAcc: 1, nonsenseAcc: null, hardest: [] });
    const all = await first((cb) => P.progress.readAll(cb), (v) => v?.[KA]?.['2026-12-13']?.devices === 2);
    expect(all[KA]['2026-12-13']).toMatchObject({ stage: 3, wordsMastered: 11, minutes: 17.35, items: 26, firstTry: 21, hints: 3, devices: 2 });
  });

  it('messages and gifts: only the recipient gets them; old messages are cleaned up', async () => {
    const box = [];
    const off = B.inbox(KB, (b) => box.push(b));
    await A.sendMsg(KA, KB, { phraseId: 'come-play', stickerId: 'heart' });
    await A.sendGift(KA, KB, 'rug-mint');
    await expect(A.sendMsg(KA, KB, { phraseId: 'free text' })).rejects.toThrow(/unknown phrase/);
    const got = await until(() => box.find((b) => b.msgs.length === 1 && b.gifts.length === 1));
    expect(got.msgs[0]).toMatchObject({ from: KA, phraseId: 'come-play', stickerId: 'heart' });
    await B.claimGift(KB, got.gifts[0].id);
    await until(() => box.at(-1).gifts.length === 0);
    off();
    const denied = await first((cb) => A.inbox(KB, cb), (b, err) => !!err);
    expect(String(denied)).toMatch(/permission/i);
    // a 61-day-old message (written as the server would have, 61 days ago) is deleted by the recipient's device
    await env.withSecurityRulesDisabled(async (ctx) => {
      const fams = (await ctx.database(NS_URL).ref('families').once('value')).val();
      const f = Object.keys(fams)[0];
      await ctx.database(NS_URL).ref(`families/${f}/msgs/${KB}/-Nold00000000000000a`).set({ from: KA, phraseId: 'hi', ts: Date.now() - 61 * DAY });
    });
    expect(await B.pruneMsgs(KB)).toBe(1);
    expect(await B.pruneMsgs(KB)).toBe(0);
  });

  it('a word game: asked, answered, all five games played to the end over the wire with the same log on both, then gone', async () => {
    const node = async () => {
      let v;
      await env.withSecurityRulesDisabled(async (ctx) => { v = (await ctx.database(NS_URL).ref('families').once('value')).val(); });
      return Object.values(v)[0].matches ?? null;
    };
    const wire = (c) => ({ watch: (cb) => c.matches.watch(KA, KB, cb), send: (m) => c.matches.send(KA, KB, m), end: () => c.matches.end(KA, KB) });
    for (const game of PLAY_GAMES) {
      await A.matches.ask(KA, KB, game.id);
      expect(await first((cb) => B.matches.watch(KA, KB, cb), (v) => !!v)).toMatchObject({ game: game.id, moves: [] });
      await B.matches.answer(KA, KB, 'in');
      await first((cb) => A.matches.watch(KA, KB, cb), (v) => v?.ans === 'in');
      const pair = [[A, 2], [B, 8]].map(([c, stage], seat) => joinMatch(game, { data, stage, seed: `${game.id}${seat}`, seen: [], seat, wire: wire(c) }));
      await Promise.all(pair.map((t) => t.ready));
      for (let i = 0; i < 100 && !pair[0].m.over; i++) {
        const t = pair[pair[0].m.turn];
        const c = t.m.ctx(t.seat);
        expect(t.play(game.ready?.(t.m.state, t.seat, c) ?? game.bot(t.m.state, t.seat, c))).toBeTruthy();
        expect(await pair[1 - t.seat].next()).toBe(true);
      }
      expect(pair[0].m.over, game.id).toBe(true);
      expect(JSON.stringify(pair[0].m.log)).toBe(JSON.stringify(pair[1].m.log));
      await until(async () => (await node()) === null);
      pair.forEach((t) => t.leave());
    }
  }, 60000);

  it('a word game whose line drops for a moment ends for both, leaves nothing, and a new one can be asked', async () => {
    await A.matches.ask(KA, KB, 'rhyme');
    await B.matches.answer(KA, KB, 'in');
    const seen = [];
    const offA = A.matches.watch(KA, KB, (v) => seen.push(v));
    await until(() => seen.at(-1)?.ans === 'in');
    B.goOffline();
    await until(() => seen.at(-1) === null);
    B.goOnline();
    await until(() => B.status().connected);
    await expect(B.matches.send(KA, KB, { type: 'hit', card: 0, n: 0, seat: 1 })).rejects.toThrow(/permission/i);
    offA();
    await B.matches.ask(KB, KA, 'silly');
    expect(await first((cb) => A.matches.watch(KB, KA, cb), (v) => !!v)).toMatchObject({ game: 'silly' });
    await A.matches.answer(KB, KA, 'no');
    await expect(A.matches.answer(KB, KA, 'in')).rejects.toThrow(/permission/i);
    await B.matches.end(KB, KA);
    expect(await first((cb) => A.matches.watch(KB, KA, cb), (v) => v === null)).toBe(null);
  });

  it('leaving the family removes the device and the local state', async () => {
    await B.leaveFamily();
    expect(B.status().joined).toBe(false);
  });
});
