// The database rules on the emulator (npm run test:rules). Every family, code and id here is made up for the test.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { familyIdFor, newCode, newKidId, parentKeyFor } from '../../src/lib/live-code.js';
import { allowLists, WEAR_SLOTS } from '../../src/lib/live-schema.js';

// RULES_FILE: run the same tests against another rules file (the mutation check in app/docs/live.md).
const RULES = readFileSync(process.env.RULES_FILE || fileURLToPath(new URL('../../database.rules.json', import.meta.url)), 'utf8');
const TS = { '.sv': 'timestamp' };
const DAY = 24 * 60 * 60 * 1000;
const recipe = { v: 2, skin: 'caramel', hair: 'wavy', hairColor: 'chocolate', outfit: 'popstar', face: 'happy' };
const record = (date) => ({ date, stage: 3, wordsMastered: 12, minutes: 21.5, items: 30, firstTry: 24, hints: 4, realAcc: 0.8, nonsenseAcc: 0.75, hardest: ['msg-z0-1-unicorn'] });
const pid = () => '-N' + Math.random().toString(36).slice(2, 12).padEnd(18, 'x').slice(0, 18); // 20-char push-id shape

let env;
let fid; let pk; let F;
const KA = newKidId();
const KB = newKidId();
const db = (uid) => env.authenticatedContext(uid).database();
const at = (uid, path) => db(uid).ref(`${F}/${path}`);
const admin = async (fn) => env.withSecurityRulesDisabled((ctx) => fn(ctx.database()));

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-word-sparkle', database: { rules: RULES } });
});
afterAll(async () => env?.cleanup());

// A fresh family before every test: parent device P creates it, kid devices A (girl KA) and B (girl KB) join.
beforeEach(async () => {
  await env.clearDatabase();
  fid = await familyIdFor(newCode());
  pk = await parentKeyFor(fid, newCode());
  F = `families/${fid}`;
  await assertSucceeds(db('P').ref(F).update({ meta: { v: 1, by: 'P', t: TS }, [`pkeys/${pk}`]: true, 'devices/P': { role: 'parent', pk, t: TS } }));
  for (const [uid, kid, nick] of [['A', KA, 'Star'], ['B', KB, 'Moon']]) {
    await assertSucceeds(at(uid, `devices/${uid}`).set({ role: 'kid', t: TS }));
    await assertSucceeds(db(uid).ref(F).update({ [`devices/${uid}/kids/${kid}`]: true, [`kids/${kid}`]: { nick, recipe, t: TS } }));
  }
});

describe('creating and joining', () => {
  it('a second create on an existing family is refused', async () => {
    await assertFails(db('X').ref(F).update({ meta: { v: 1, by: 'X', t: TS }, [`pkeys/${'a'.repeat(64)}`]: true, 'devices/X': { role: 'kid', t: TS } }));
  });
  it('a create must register its own device and a parent key, as itself', async () => {
    const f2 = `families/${await familyIdFor(newCode())}`;
    await assertFails(db('X').ref(f2).update({ meta: { v: 1, by: 'X', t: TS }, 'devices/X': { role: 'kid', t: TS } }));
    await assertFails(db('X').ref(f2).update({ meta: { v: 1, by: 'Y', t: TS }, [`pkeys/${'b'.repeat(64)}`]: true, 'devices/X': { role: 'kid', t: TS } }));
    await assertFails(db('X').ref('families/not-a-fid').update({ meta: { v: 1, by: 'X', t: TS }, [`pkeys/${'b'.repeat(64)}`]: true, 'devices/X': { role: 'kid', t: TS } }));
  });
  it('a wrong family code creates nothing and reveals nothing', async () => {
    const wrong = `families/${await familyIdFor(newCode())}`;
    await assertFails(db('X').ref(`${wrong}/devices/X`).set({ role: 'kid', t: TS }));
    await assertFails(db('X').ref(`${wrong}/meta`).once('value'));
    await admin(async (d) => expect((await d.ref('families').once('value')).val()).toEqual({ [fid]: expect.any(Object) }));
  });
  it('nobody can list families or read a whole family', async () => {
    for (const uid of ['A', 'P', 'X']) {
      await assertFails(db(uid).ref('families').once('value'));
      await assertFails(db(uid).ref(F).once('value'));
      await assertFails(db(uid).ref('/').once('value'));
    }
  });
  it('a device registers only itself', async () => {
    await assertFails(at('A', 'devices/Z').set({ role: 'kid', t: TS }));
  });
  it('parent role needs a valid parent key and no girls on the device', async () => {
    await assertFails(at('A', 'devices/A').set({ role: 'parent', t: TS }));
    await assertFails(at('A', 'devices/A').set({ role: 'parent', pk: 'c'.repeat(64), t: TS }));
    await assertFails(at('A', 'devices/A').set({ role: 'parent', pk, t: TS, kids: { [KA]: true } }));
    await assertFails(at('A', 'devices/A/role').set('parent'));
    await assertSucceeds(at('C', 'devices/C').set({ role: 'parent', pk, t: TS }));
  });
  it('the parent keys are unreadable, even for a parent', async () => {
    for (const uid of ['P', 'A', 'X']) await assertFails(at(uid, 'pkeys').once('value'));
    await assertFails(at('P', `pkeys/${pk}`).once('value'));
  });
  it('a kid device cannot add a parent key; a parent device can', async () => {
    await assertFails(at('A', `pkeys/${'d'.repeat(64)}`).set(true));
    await assertSucceeds(at('P', `pkeys/${'e'.repeat(64)}`).set(true));
  });
  it('devices are readable by themselves and by parents only', async () => {
    await assertSucceeds(at('A', 'devices/A').once('value'));
    await assertFails(at('A', 'devices/B').once('value'));
    await assertSucceeds(at('P', 'devices/B').once('value'));
  });
  it('claiming a girl needs her to exist', async () => {
    await assertFails(at('A', `devices/A/kids/${newKidId()}`).set(true));
  });
  it('a device can leave', async () => {
    await assertSucceeds(at('A', 'devices/A').remove());
  });
});

describe('a non-member is refused everywhere', () => {
  const paths = () => ['meta', 'kids', `kids/${KA}`, `homes/${KA}`, `presence/${KA}`, `gifts/${KA}`, `msgs/${KA}`, 'progress', `progress/${KA}`, 'devices', 'devices/A', 'pkeys'];
  it('reads', async () => {
    for (const p of paths()) {
      await assertFails(at('X', p).once('value'));
      await assertFails(env.unauthenticatedContext().database().ref(`${F}/${p}`).once('value'));
    }
  });
  it('writes', async () => {
    const X = db('X');
    await assertFails(X.ref(`${F}/kids/${KA}`).set({ nick: 'Evil', recipe, t: TS }));
    await assertFails(X.ref(`${F}/homes/${KA}`).set({ v: 1, bg: 'bedroom', t: TS }));
    await assertFails(X.ref(`${F}/presence/${KA}/${KA}`).set({ x: 1, y: 1, expr: 'happy', recipe, t: TS }));
    await assertFails(X.ref(`${F}/msgs/${KA}/${pid()}`).set({ from: KB, phraseId: 'hi', ts: TS }));
    await assertFails(X.ref(`${F}/progress/${KA}/2026-12-14/X`).set(record('2026-12-14')));
    await assertFails(X.ref(`${F}/meta`).remove());
    await assertFails(env.unauthenticatedContext().database().ref(`${F}/devices/anon`).set({ role: 'kid', t: TS }));
  });
});

describe('a member on its own paths', () => {
  it('reads the family it needs: meta, girls, homes, presence', async () => {
    for (const p of ['meta', 'kids', `homes/${KB}`, `presence/${KB}`]) await assertSucceeds(at('A', p).once('value'));
  });
  it('writes her own girl, home, presence and progress', async () => {
    await assertSucceeds(at('A', `kids/${KA}`).set({ nick: "Star-Bo", recipe: { ...recipe, pet: 'kitty', ...Object.fromEntries(WEAR_SLOTS.map((s) => [s, allowLists()[s][0]])) }, t: TS }));
    await assertSucceeds(at('A', `homes/${KA}`).set({ v: 2, bg: 'bedroom', items: [{ uid: 'i1', id: 'bed', x: 2100.5, y: 545, z: 15450, flip: false }, { id: 'rug-mint', x: 0.5, y: 0.9, flip: true }], t: TS }));
    await assertSucceeds(at('A', `knocks/${KB}/${KA}`).set({ t: TS })); // a visit: she knocks, her sister lets her in
    await assertSucceeds(at('B', `knocks/${KB}/${KA}/ans`).set('in'));
    await assertSucceeds(at('A', `presence/${KB}/${KA}`).set({ x: 400, y: 560, expr: 'giggle', recipe, t: TS }));
    await assertSucceeds(at('A', `presence/${KB}/${KA}`).update({ x: 2900, t: TS }));
    await assertSucceeds(at('A', `progress/${KA}/2026-12-14/A`).set(record('2026-12-14')));
  });
  it('cannot write the sister’s girl, home, presence or progress', async () => {
    await assertFails(at('A', `kids/${KB}`).set({ nick: 'Moon', recipe, t: TS }));
    await assertFails(at('A', `homes/${KB}`).set({ v: 1, bg: 'bedroom', t: TS }));
    await assertFails(at('A', `presence/${KA}/${KB}`).set({ x: 1, y: 1, expr: 'happy', recipe, t: TS }));
    await assertFails(at('A', `progress/${KB}/2026-12-14/A`).set(record('2026-12-14')));
    await assertFails(at('A', `progress/${KA}/2026-12-14/B`).set(record('2026-12-14')));
  });
  it('presence only in a home of this family', async () => {
    await assertFails(at('A', `presence/${newKidId()}/${KA}`).set({ x: 1, y: 1, expr: 'happy', recipe, t: TS }));
  });
  it('a parent device holds no girl and cannot write her things', async () => {
    await assertFails(at('P', `devices/P/kids/${KA}`).set(true));
    await assertFails(at('P', `progress/${KA}/2026-12-14/P`).set(record('2026-12-14')));
    await assertFails(at('P', `presence/${KA}/${KA}`).set({ x: 1, y: 1, expr: 'happy', recipe, t: TS }));
  });
});

describe('visits: she knocks, and only her sister lets her in (T5.2)', () => {
  const pres = { x: 400, y: 560, expr: 'happy', recipe, t: TS };
  it('without a "come in" she cannot be in her sister’s room', async () => {
    await assertFails(at('A', `presence/${KB}/${KA}`).set(pres));
    await assertSucceeds(at('A', `knocks/${KB}/${KA}`).set({ t: TS }));
    await assertFails(at('A', `presence/${KB}/${KA}`).set(pres)); // knocking is not being let in
    await assertSucceeds(at('B', `knocks/${KB}/${KA}/ans`).set('no'));
    await assertFails(at('A', `presence/${KB}/${KA}`).set(pres)); // "not now"
  });
  it('she knocks only as herself, on a sister’s door, with no answer of her own', async () => {
    await assertFails(at('A', `knocks/${KA}/${KB}`).set({ t: TS })); // as her sister
    await assertFails(at('A', `knocks/${KA}/${KA}`).set({ t: TS })); // on her own door
    await assertFails(at('A', `knocks/${newKidId()}/${KA}`).set({ t: TS })); // no such girl
    await assertFails(at('A', `knocks/${KB}/${KA}`).set({ t: TS, ans: 'in' })); // letting herself in
    await assertFails(at('A', `knocks/${KB}/${KA}`).set({ t: TS, note: 'x' }));
    await assertFails(at('A', `knocks/${KB}/${KA}`).set({ t: Date.now() - 60 * 60 * 1000 }));
    await assertFails(at('X', `knocks/${KB}/${KA}`).set({ t: TS })); // not in the family
    await assertFails(at('P', `knocks/${KB}/${KA}`).set({ t: TS })); // a parent device holds no girl
    await assertSucceeds(at('A', `knocks/${KB}/${KA}`).set({ t: TS }));
    await assertFails(at('A', `knocks/${KB}/${KA}/ans`).set('in')); // still no answering her own knock
    await assertFails(at('A', `knocks/${KB}/${KA}`).update({ ans: 'in' }));
    await assertFails(at('A', `knocks/${KB}/${KA}`).set({ t: TS })); // a knock is not rewritten (take it back first)
  });
  it('only the host answers, only in or no, only to a knock that is there', async () => {
    await assertFails(at('B', `knocks/${KB}/${KA}/ans`).set('in')); // nobody knocked
    await assertSucceeds(at('A', `knocks/${KB}/${KA}`).set({ t: TS }));
    await assertFails(at('B', `knocks/${KB}/${KA}/ans`).set('maybe'));
    await assertFails(at('X', `knocks/${KB}/${KA}/ans`).set('in'));
    await assertFails(at('P', `knocks/${KB}/${KA}/ans`).set('in'));
    await assertSucceeds(at('B', `knocks/${KB}/${KA}/ans`).set('in'));
    await assertFails(at('B', `knocks/${KB}/${KA}/t`).set(TS)); // the host answers; she does not rewrite the knock
  });
  it('who reads a knock: the host’s and the guest’s devices only', async () => {
    await assertSucceeds(at('A', `knocks/${KB}/${KA}`).set({ t: TS }));
    await assertSucceeds(at('B', `knocks/${KB}`).once('value'));
    await assertSucceeds(at('A', `knocks/${KB}/${KA}`).once('value'));
    await assertFails(at('A', `knocks/${KB}`).once('value'));
    await assertFails(at('X', `knocks/${KB}/${KA}`).once('value'));
  });
  it('let in, she moves in her sister’s room; either girl ends it, and then she cannot come back without a knock', async () => {
    await assertSucceeds(at('A', `knocks/${KB}/${KA}`).set({ t: TS }));
    await assertSucceeds(at('B', `knocks/${KB}/${KA}/ans`).set('in'));
    await assertSucceeds(at('A', `presence/${KB}/${KA}`).set({ ...pres, seat: 'i3', hop: 2 }));
    await assertSucceeds(at('A', `presence/${KB}/${KA}`).update({ x: 900, hop: 3, t: TS }));
    await assertFails(at('A', `presence/${KB}/${KA}`).update({ hop: -1, t: TS }));
    await assertFails(at('A', `presence/${KB}/${KA}`).update({ hop: 1.5, t: TS }));
    await assertFails(at('B', `presence/${KB}/${KA}`).set(pres)); // the host cannot move her guest
    await assertFails(at('A', `presence/${KB}/${KB}`).update({ x: 1, t: TS })); // nor the guest the host
    await assertSucceeds(at('B', `presence/${KB}/${KA}`).remove()); // the host sees her out
    await assertSucceeds(at('B', `knocks/${KB}/${KA}`).remove());
    await assertFails(at('A', `presence/${KB}/${KA}`).set(pres));
    // the guest may always leave and take her knock back; a non-member may not
    await assertSucceeds(at('A', `knocks/${KB}/${KA}`).set({ t: TS }));
    await assertFails(at('X', `knocks/${KB}/${KA}`).remove());
    await assertSucceeds(at('A', `knocks/${KB}/${KA}`).remove());
    await assertSucceeds(at('A', `presence/${KB}/${KA}`).remove());
  });
  it('a guest cannot remove the host from her own room; the host keeps her presence', async () => {
    await assertSucceeds(at('B', `presence/${KB}/${KB}`).set(pres));
    await assertFails(at('A', `presence/${KB}/${KB}`).remove());
  });
});

describe('her owned pieces, for her sister’s gift list (T5.2)', () => {
  it('her device publishes known ids only; nobody else writes them; the family reads them', async () => {
    await assertSucceeds(at('A', `kids/${KA}/owned`).set({ 'rug-mint': true, [allowLists().giftItems.at(-1)]: true }));
    await assertFails(at('A', `kids/${KA}/owned`).set({ bed: true })); // a basic is never a shop piece
    await assertFails(at('A', `kids/${KA}/owned`).set({ 'rug-mint': 'yes' }));
    await assertFails(at('A', `kids/${KA}/owned/nope`).set(true));
    await assertFails(at('B', `kids/${KA}/owned/rug-mint`).set(true)); // her sister cannot write them
    const snap = await assertSucceeds(at('B', `kids/${KA}/owned`).once('value'));
    expect(Object.keys(snap.val())).toContain('rug-mint');
  });
});

describe('gifts and messages are sent only as herself', () => {
  it('a kid cannot write a gift or message from her sister, nor into her own inbox as her sister', async () => {
    await assertFails(at('A', `gifts/${KB}/${pid()}`).set({ from: KB, itemId: 'rug-mint', ts: TS }));
    await assertFails(at('A', `gifts/${KA}/${pid()}`).set({ from: KB, itemId: 'rug-mint', ts: TS }));
    await assertFails(at('A', `msgs/${KA}/${pid()}`).set({ from: KB, phraseId: 'hi', ts: TS }));
    await assertFails(at('P', `gifts/${KB}/${pid()}`).set({ from: KA, itemId: 'rug-mint', ts: TS }));
    await assertSucceeds(at('A', `gifts/${KB}/${pid()}`).set({ from: KA, itemId: 'rug-mint', ts: TS }));
  });
});

describe('progress: the twins never see each other’s numbers', () => {
  beforeEach(async () => {
    await assertSucceeds(at('A', `progress/${KA}/2026-12-14/A`).set(record('2026-12-14')));
    await assertSucceeds(at('B', `progress/${KB}/2026-12-14/B`).set(record('2026-12-14')));
  });
  it('a kid device cannot read the sister’s progress (nor her own, nor all of it)', async () => {
    await assertFails(at('A', `progress/${KB}`).once('value'));
    await assertFails(at('A', `progress/${KB}/2026-12-14/B`).once('value'));
    await assertFails(at('A', `progress/${KA}`).once('value'));
    await assertFails(at('A', 'progress').once('value'));
  });
  it('a device that claims the sister still reads no progress', async () => {
    await assertSucceeds(at('A', `devices/A/kids/${KB}`).set(true)); // allowed: linking a girl on a second tablet
    await assertFails(at('A', `progress/${KB}`).once('value'));
  });
  it('a parent device reads everyone’s', async () => {
    const snap = await assertSucceeds(at('P', 'progress').once('value'));
    expect(Object.keys(snap.val()).sort()).toEqual([KA, KB].sort());
  });
});

describe('validation: ids only, no free text, right types and sizes', () => {
  const msg = (extra) => at('A', `msgs/${KB}/${pid()}`).set({ from: KA, ts: TS, ...extra });
  it('accepts a phrase, a sticker or both', async () => {
    await assertSucceeds(msg({ phraseId: 'hi' }));
    await assertSucceeds(msg({ stickerId: 'heart' }));
    await assertSucceeds(msg({ phraseId: 'come-play', stickerId: 'star' }));
  });
  it('rejects bad messages', async () => {
    await assertFails(msg({ phraseId: 'not-a-phrase' }));
    await assertFails(msg({ phraseId: 'hi there' }));
    await assertFails(msg({ stickerId: 'skull' }));
    await assertFails(msg({}));
    await assertFails(msg({ phraseId: 'hi', text: 'free text' }));
    await assertFails(msg({ phraseId: 7 }));
    await assertFails(at('A', `msgs/${KB}/${pid()}`).set({ from: KB, phraseId: 'hi', ts: TS })); // spoofed sender
    await assertFails(at('A', `msgs/${KA}/${pid()}`).set({ from: KA, phraseId: 'hi', ts: TS })); // to herself
    await assertFails(at('A', `msgs/${KB}/short`).set({ from: KA, phraseId: 'hi', ts: TS })); // not a push id
    await assertFails(msg({ phraseId: 'hi', ts: Date.now() + 10 * 60 * 1000 }));
    await assertFails(at('A', `msgs/${newKidId()}/${pid()}`).set({ from: KA, phraseId: 'hi', ts: TS })); // no such girl
  });
  it('a sent message cannot be edited', async () => {
    const id = pid();
    await assertSucceeds(at('A', `msgs/${KB}/${id}`).set({ from: KA, phraseId: 'hi', ts: TS }));
    await assertFails(at('A', `msgs/${KB}/${id}`).set({ from: KA, phraseId: 'bye', ts: TS }));
    await assertFails(at('A', `msgs/${KB}/${id}/phraseId`).set('bye'));
  });
  it('rejects bad gifts', async () => {
    await assertSucceeds(at('A', `gifts/${KB}/${pid()}`).set({ from: KA, itemId: 'rug-mint', ts: TS }));
    await assertFails(at('A', `gifts/${KB}/${pid()}`).set({ from: KA, itemId: 'bed', ts: TS })); // a basic, not giftable
    await assertFails(at('A', `gifts/${KB}/${pid()}`).set({ from: KA, ts: TS }));
  });
  it('rejects bad girls', async () => {
    const kid = (v) => at('A', `kids/${KA}`).set({ recipe, t: TS, ...v });
    await assertFails(kid({ nick: 'Abcdefghijklm' })); // 13 > 12
    await assertFails(kid({ nick: 'hi!! call me' }));
    await assertFails(kid({ nick: '' }));
    await assertFails(kid({ nick: 42 }));
    await assertFails(kid({ nick: 'Star', note: 'x' }));
    await assertFails(kid({ nick: 'Star', recipe: { ...recipe, skin: 'green' } }));
    await assertFails(kid({ nick: 'Star', recipe: { ...recipe, pet: 'tiger' } }));
    await assertFails(kid({ nick: 'Star', recipe: { ...recipe, hat: 'x' } }));
  });
  it('rejects bad presence', async () => {
    const pres = (v) => at('A', `presence/${KA}/${KA}`).set({ x: 400, y: 560, expr: 'happy', recipe, t: TS, ...v });
    await assertFails(pres({ t: Date.now() + 60 * 60 * 1000 })); // an hour ahead
    await assertFails(pres({ t: Date.now() - 60 * 60 * 1000 })); // an hour old
    await assertFails(pres({ t: 'now' }));
    await assertFails(pres({ x: '400' }));
    await assertFails(pres({ x: -1 }));
    await assertFails(pres({ y: 1e9 }));
    await assertFails(pres({ expr: 'angry' }));
    await assertFails(pres({ say: 'hello' }));
    await assertFails(pres({ seat: 'bed' })); // a seat is a piece uid
    await assertFails(pres({ seat: 3 }));
  });
  it('accepts her seat in presence and in her home (T4.10), and standing up removes it', async () => {
    await assertSucceeds(at('A', `presence/${KA}/${KA}`).set({ x: 400, y: 560, expr: 'happy', recipe, seat: 'i2', t: TS }));
    await assertSucceeds(at('A', `presence/${KA}/${KA}`).update({ seat: null, t: TS }));
    await assertSucceeds(at('A', `homes/${KA}`).set({ v: 2, bg: 'bedroom', items: [{ uid: 'i2', id: 'bed', x: 1700, y: 545, flip: false }], seat: 'i2', t: TS }));
  });
  it('rejects bad homes', async () => {
    const home = (v) => at('A', `homes/${KA}`).set({ v: 1, bg: 'bedroom', t: TS, ...v });
    await assertFails(home({ bg: 'castle' }));
    await assertFails(home({ v: 'one' }));
    await assertFails(home({ items: { 0: { id: 'throne', x: 1, y: 1, flip: false } } }));
    await assertFails(home({ items: { 0: { id: 'bed', x: 1, y: 1 } } }));
    await assertFails(home({ items: { 0: { id: 'bed', x: 1, y: 1, flip: false, label: 'my bed' } } }));
    await assertFails(home({ items: { 100: { id: 'bed', x: 1, y: 1, flip: false } } })); // 100 items at most
    await assertFails(home({ items: { 0: { id: 'bed', x: 20000, y: 1, flip: false } } }));
    await assertFails(home({ title: 'x' }));
    await assertFails(home({ seat: 'the bed' }));
    await assertFails(home({ seat: true }));
  });
  it('rejects bad progress', async () => {
    const day = (v, date = '2026-12-14') => at('A', `progress/${KA}/${date}/A`).set({ ...record(date), ...v });
    await assertFails(day({ note: 'she was tired' }));
    await assertFails(day({ minutes: 2000 }));
    await assertFails(day({ items: 2.5 }));
    await assertFails(day({ stage: 99 }));
    await assertFails(day({ realAcc: 1.5 }));
    await assertFails(day({ hardest: ['two words'] }));
    await assertFails(day({ hardest: ['a', 'b', 'c', 'd', 'e', 'f'] }));
    await assertFails(day({ date: '2026-12-15' }));
    await assertFails(at('A', `progress/${KA}/yesterday/A`).set(record('yesterday')));
  });
});

describe('inboxes and the 60-day clean-up', () => {
  const oldId = '-Nold00000000000000a';
  beforeEach(async () => {
    await admin((d) => d.ref(`${F}/msgs/${KB}/${oldId}`).set({ from: KA, phraseId: 'hi', ts: Date.now() - 61 * DAY }));
  });
  it('only the recipient reads her inbox', async () => {
    await assertSucceeds(at('B', `msgs/${KB}`).once('value'));
    await assertFails(at('A', `msgs/${KB}`).once('value'));
    await assertFails(at('A', `gifts/${KB}`).once('value'));
    await assertFails(at('P', `msgs/${KB}`).once('value'));
  });
  it('the recipient deletes old messages; the sender cannot', async () => {
    await assertFails(at('A', `msgs/${KB}/${oldId}`).remove());
    await assertSucceeds(at('B', `msgs/${KB}`).update({ [oldId]: null }));
    await admin(async (d) => expect((await d.ref(`${F}/msgs/${KB}/${oldId}`).once('value')).exists()).toBe(false));
  });
  it('the query the client uses to find old messages is allowed', async () => {
    const snap = await assertSucceeds(at('B', `msgs/${KB}`).orderByChild('ts').endAt(Date.now() - 60 * DAY).once('value'));
    expect(Object.keys(snap.val())).toEqual([oldId]);
  });
  it('the recipient claims (deletes) a gift; the sender cannot', async () => {
    const id = pid();
    await assertSucceeds(at('A', `gifts/${KB}/${id}`).set({ from: KA, itemId: 'rug-mint', ts: TS }));
    await assertFails(at('A', `gifts/${KB}/${id}`).remove());
    await assertSucceeds(at('B', `gifts/${KB}/${id}`).remove());
  });
  it('a parent may delete messages', async () => {
    await assertSucceeds(at('P', `msgs/${KB}/${oldId}`).remove());
  });
});
