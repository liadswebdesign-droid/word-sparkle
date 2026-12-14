// lib/family.js over a fake live client: alone it does nothing; knocks end calmly; a gift is paid once, after the server
// took it; an unwrapped gift is claimed. The real client and rules are tested on the emulator (tests/rules/).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let state = null; // what live-local's liveState() returns
let fake = null;
let loads = 0;
vi.mock('./live-local.js', () => ({
  liveState: () => state,
  loadLive: async () => {
    loads++;
    return { getLive: () => fake };
  },
}));

const { family, KNOCK_WAIT_MS } = await import('./family.js');
const { profileStore } = await import('./store.js');
const { isOwned } = await import('./shop.js');

const tick = () => new Promise((r) => setTimeout(r, 0));
function makeFake() {
  const cb = {};
  let where = null;
  const f = {
    cb,
    onStatus: (fn) => (fn({ connected: true }), () => {}),
    kids: { subscribe: (fn) => ((cb.kids = fn), fn({ kA: { nick: 'Star', recipe: null, owned: [] }, kB: { nick: 'Moon', recipe: null, owned: ['rug-mint'] } }), () => {}) },
    presence: {
      subscribe: (room, fn) => ((cb[`p:${room}`] = fn), fn({}), () => {}),
      enter: vi.fn(async (room) => { where = { room }; }),
      move: vi.fn(),
      leave: vi.fn(async () => { where = null; }),
      where: () => where,
    },
    knocks: {
      subscribe: (host, fn) => ((cb[`k:${host}`] = fn), fn({}), () => {}),
      watch: (host, guest, fn) => ((cb.watch = fn), fn(null), () => { cb.watch = null; }),
      knock: vi.fn(async () => {}),
      answer: vi.fn(async () => {}),
      end: vi.fn(async () => {}),
    },
    inbox: (kid, fn) => ((cb.inbox = fn), fn({ msgs: [], gifts: [] }), () => {}),
    homes: { publish: vi.fn(async () => {}), subscribe: () => () => {} },
    publishOwned: vi.fn(async () => {}),
    claimGift: vi.fn(async () => {}),
    sendGift: vi.fn(async () => 'push-id'),
    sendMsg: vi.fn(async () => 'push-id'),
    serverNow: () => Date.now(),
  };
  return f;
}

beforeEach(() => {
  family._reset();
  fake = makeFake();
  loads = 0;
  state = { fid: 'f1', role: 'kid', code: null, kids: { pA: 'kA' } };
});
afterEach(() => vi.useRealTimers());

describe('lib/family.js (T5.2)', () => {
  it('alone (no family), on a parent device or for a girl not in the family: off, and the live chunk never loads', async () => {
    for (const s of [null, { fid: 'f1', role: 'parent', kids: {} }, { fid: 'f1', role: 'kid', kids: { other: 'kZ' } }]) {
      state = s;
      family._reset();
      const off = family.attach('pA', 'home');
      await tick();
      expect(family.get().on).toBe(false);
      off();
    }
    expect(loads).toBe(0);
  });

  it('home: she is in her own room; her sister shows as home when she is in hers', async () => {
    const off = family.attach('pA', 'home');
    await tick();
    expect(family.get()).toMatchObject({ on: true, ready: true, myKid: 'kA' });
    expect(fake.presence.enter).toHaveBeenCalledWith('kA', expect.objectContaining({ kidId: 'kA' }));
    expect(family.get().sisters).toEqual([expect.objectContaining({ kidId: 'kB', nick: 'Moon', home: false })]);
    fake.cb['p:kB']({ kB: { x: 1, y: 1, t: Date.now() } });
    expect(family.get().sisters[0].home).toBe(true);
    off();
  });

  it('a knock "not now" or with no answer ends calmly and takes the knock away', async () => {
    vi.useFakeTimers();
    const off = family.attach('pA', 'home');
    await vi.runOnlyPendingTimersAsync();
    fake.cb['p:kB']({ kB: { t: Date.now() } });
    await family.knock('kB');
    expect(family.get().out).toEqual({ host: 'kB', phase: 'waiting' });
    fake.cb.watch({ t: 1, ans: 'no' });
    expect(family.get().out).toEqual({ host: 'kB', phase: 'no' });
    expect(fake.knocks.end).toHaveBeenCalledWith('kB', 'kA');
    family.clearOut();
    fake.knocks.end.mockClear();
    await family.knock('kB');
    await vi.advanceTimersByTimeAsync(KNOCK_WAIT_MS + 10);
    expect(family.get().out).toEqual({ host: 'kB', phase: 'later' });
    expect(fake.knocks.end).toHaveBeenCalledWith('kB', 'kA');
    off();
  });

  it('let in: "in" sends her on the visit; the pass going away ends it', async () => {
    const off = family.attach('pA', 'home');
    await tick();
    fake.cb['p:kB']({ kB: { t: Date.now() } });
    await family.knock('kB');
    fake.cb.watch({ t: 1, ans: 'in' });
    expect(family.get().out).toEqual({ host: 'kB', phase: 'in' });
    const offV = family.attach('pA', 'visit');
    off();
    expect(await family.enterVisit('kB', { x: 1200, y: 590 })).toBe(true);
    expect(fake.presence.enter).toHaveBeenLastCalledWith('kB', expect.objectContaining({ kidId: 'kA', seat: null }));
    fake.cb.watch(null);
    expect(family.get().visitOver).toBe('kB');
    await family.leaveVisit();
    expect(fake.presence.leave).toHaveBeenCalled();
    offV();
  });

  it('the host lets her in or not; leaving home sees a guest out', async () => {
    vi.useFakeTimers();
    const off = family.attach('pA', 'home');
    await vi.runOnlyPendingTimersAsync();
    fake.cb['k:kA']({ kB: { t: Date.now() } });
    expect(family.get().door).toEqual(['kB']);
    fake.cb['k:kA']({ kB: { t: Date.now() - 2 * 60 * 1000 } }); // a stale knock is not rung
    expect(family.get().door).toEqual([]);
    family.answer('kB', 'in');
    expect(fake.knocks.answer).toHaveBeenCalledWith('kA', 'kB', 'in');
    fake.cb['p:kA']({ kA: { t: 1 }, kB: { x: 5, t: 1 } });
    expect(Object.keys(family.get().guests)).toEqual(['kB']);
    off();
    await vi.advanceTimersByTimeAsync(5000);
    expect(fake.knocks.end).toHaveBeenCalledWith('kA', 'kB');
    expect(fake.presence.leave).toHaveBeenCalled();
  });

  it('a gift: paid once, only after the server took it; not paid when it failed; never the same piece twice', async () => {
    const st = profileStore('pA');
    st.set('sparkles', 10);
    st.set('gifts-sent', {});
    const off = family.attach('pA', 'home');
    await tick();
    fake.sendGift.mockRejectedValueOnce(new Error('offline'));
    expect(await family.sendGift('kB', 'beanbag-bun')).toEqual({ ok: false, reason: 'offline' });
    expect(st.get('sparkles')).toBe(10);
    expect(await family.sendGift('kB', 'beanbag-bun')).toEqual({ ok: true });
    expect(st.get('sparkles')).toBe(7);
    expect(await family.sendGift('kB', 'beanbag-bun')).toEqual({ ok: false, reason: 'has' });
    expect(await family.sendGift('kB', 'rug-mint')).toEqual({ ok: false, reason: 'has' }); // she owns it
    expect(st.get('sparkles')).toBe(7);
    expect(fake.sendGift).toHaveBeenCalledTimes(2);
    st.set('sparkles', 1);
    expect(await family.sendGift('kB', 'toy-chest-gift')).toEqual({ ok: false, reason: 'short' });
    off();
  });

  it('a wrapped gift: unwrapped once, claimed on the server; one she opened before is just cleared', async () => {
    const st = profileStore('pA');
    st.set('shop-owned', []);
    st.set('gifts-opened', []);
    const off = family.attach('pA', 'home');
    await tick();
    const g = { id: '-Ngift000000000000009', from: 'kB', itemId: 'vanity-star', ts: 1 };
    fake.cb.inbox({ msgs: [], gifts: [g] });
    expect(family.get().inbox.gifts).toHaveLength(1);
    expect(family.openGift(g)).toEqual({ kind: 'furniture', id: 'vanity-star' });
    expect(isOwned(st, 'vanity-star')).toBe(true);
    expect(fake.claimGift).toHaveBeenCalledWith('kA', g.id);
    expect(fake.publishOwned).toHaveBeenLastCalledWith('kA', expect.arrayContaining(['vanity-star']));
    fake.claimGift.mockClear();
    fake.cb.inbox({ msgs: [], gifts: [g] }); // it shows up again (the delete had not reached the server)
    expect(family.get().inbox.gifts).toHaveLength(0);
    expect(fake.claimGift).toHaveBeenCalledWith('kA', g.id);
    off();
  });

  it('messages: unread until she looks; sending goes through the client', async () => {
    const off = family.attach('pA', 'home');
    await tick();
    fake.cb.inbox({ msgs: [{ id: 'm1', from: 'kB', phraseId: 'hi', ts: 1 }], gifts: [] });
    expect(family.get().unread).toBe(1);
    family.markRead();
    expect(family.get().unread).toBe(0);
    fake.cb.inbox({ msgs: [{ id: 'm1', from: 'kB', phraseId: 'hi', ts: 1 }, { id: 'm2', from: 'kB', stickerId: 'heart', ts: 2 }], gifts: [] });
    expect(family.get().unread).toBe(1);
    expect(await family.sendMsg('kB', { phraseId: 'yes' })).toEqual({ ok: true });
    expect(fake.sendMsg).toHaveBeenCalledWith('kA', 'kB', { phraseId: 'yes', stickerId: undefined });
    off();
  });
});
