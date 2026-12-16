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
  const asked = {}; // what she asked stays on the server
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
    matches: {
      watch: (host, guest, fn) => ((cb[`m:${host}:${guest}`] = fn), fn(asked[`${host}:${guest}`] ?? null), () => { delete cb[`m:${host}:${guest}`]; }),
      ask: vi.fn(async (host, guest, game) => { asked[`${host}:${guest}`] = { game, t: Date.now(), moves: [] }; }),
      answer: vi.fn(async () => {}),
      send: vi.fn(async () => {}),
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

describe('lib/family.js: word games together (T5.4d)', () => {
  const node = (more = {}) => ({ game: 'rhyme', t: Date.now(), moves: [], ...more });
  const home = async (profile = 'pA') => {
    const off = family.attach(profile, 'home');
    await tick();
    return off;
  };
  /** The other girl plays on this tablet: her id comes second. */
  const asB = () => { state = { fid: 'f1', role: 'kid', code: null, kids: { pB: 'kB' } }; };

  it('her sister can play only when the server knows matches (older rules refuse the read)', async () => {
    const off = await home();
    expect(family.get().sisters[0].canPlay).toBe(true);
    fake.cb['m:kB:kA'](null, new Error('permission_denied'));
    expect(family.get().sisters[0].canPlay).toBe(false);
    expect(family.get().invites).toEqual([]);
    off();
  });

  it('she asks: yes begins the match as seat 0; "not now" and no answer end the same calm way and take the ask away', async () => {
    const off = await home();
    await family.ask('kB', 'rhyme');
    await tick();
    expect(fake.matches.ask).toHaveBeenCalledWith('kA', 'kB', 'rhyme');
    expect(family.get().ask).toEqual({ to: 'kB', game: 'rhyme', phase: 'waiting' });
    fake.cb['m:kA:kB'](node({ ans: 'no' }));
    expect(family.get().ask).toEqual({ to: 'kB', game: 'rhyme', phase: 'no' });
    expect(fake.matches.end).toHaveBeenCalledWith('kA', 'kB');

    vi.useFakeTimers();
    await family.ask('kB', 'rhyme');
    await vi.advanceTimersByTimeAsync(KNOCK_WAIT_MS + 10);
    expect(family.get().ask.phase).toBe('later');
    vi.useRealTimers();

    await family.ask('kB', 'garden');
    await tick();
    fake.cb['m:kA:kB'](node({ game: 'garden', ans: 'in' }));
    expect(family.get().ask).toBe(null);
    expect(family.get().match).toMatchObject({ seat: 0, sister: 'kB', game: 'garden' });
    family.closeMatch();
    expect(family.get().match).toBe(null);
    off();
  });

  it('a server that refuses or a line that is down: "later", never an error', async () => {
    const off = await home();
    fake.matches.ask.mockRejectedValueOnce(new Error('permission_denied'));
    await family.ask('kB', 'rhyme');
    await tick();
    expect(family.get().ask.phase).toBe('later');
    off();
  });

  it('a sister asks: an invite only while she is home and free; a stale or answered one is not shown', async () => {
    const off = await home();
    fake.cb['m:kB:kA'](node({ t: Date.now() - 2 * 60 * 1000 }));
    expect(family.get().invites).toEqual([]);
    fake.cb['m:kB:kA'](node());
    expect(family.get().invites).toEqual([{ kidId: 'kB', game: 'rhyme' }]);
    const offRound = family.attach('pA', 'round'); // a round begins: not home, nothing is asked
    off();
    family.attach('pA', 'round')();
    expect(family.get().invites).toEqual([]);
    expect(fake.presence.where()).toBe(null);
    const offHome = family.attach('pA', 'home'); // the party
    offRound();
    expect(family.get().invites).toHaveLength(1);
    expect(await family.answerAsk('kB', 'in')).toBe(true);
    expect(fake.matches.answer).toHaveBeenCalledWith('kB', 'kA', 'in');
    expect(family.get().match).toMatchObject({ seat: 1, sister: 'kB', game: 'rhyme' });
    expect(family.get().invites).toEqual([]);
    offHome();
  });

  it('a yes that no screen is left to play: the match is taken away, not kept for later', async () => {
    vi.useFakeTimers();
    const off = family.attach('pA', 'home');
    await vi.runOnlyPendingTimersAsync();
    fake.cb['m:kB:kA'](node());
    expect(await family.answerAsk('kB', 'in')).toBe(true);
    off();
    await vi.advanceTimersByTimeAsync(5000);
    expect(fake.matches.end).toHaveBeenCalledWith('kB', 'kA');
    expect(family.get().match).toBe(null);
  });

  it('"not now" is answered; a yes that comes too late begins nothing', async () => {
    const off = await home();
    fake.cb['m:kB:kA'](node());
    await family.answerAsk('kB', 'no');
    expect(fake.matches.answer).toHaveBeenCalledWith('kB', 'kA', 'no');
    fake.cb['m:kB:kA'](node());
    fake.matches.answer.mockRejectedValueOnce(new Error('permission_denied'));
    expect(await family.answerAsk('kB', 'in')).toBe(false);
    expect(family.get().match).toBe(null);
    off();
  });

  it('both ask at once: the first id keeps her ask, the other one takes hers back and says yes', async () => {
    const off = await home();
    await family.ask('kB', 'rhyme');
    await tick();
    fake.cb['m:kB:kA'](node({ game: 'silly' })); // kA comes first: hers stands
    expect(family.get().ask.phase).toBe('waiting');
    expect(fake.matches.answer).not.toHaveBeenCalled();
    off();

    asB();
    family._reset();
    fake = makeFake();
    const offB = await home('pB');
    await family.ask('kA', 'silly');
    await tick();
    fake.cb['m:kA:kB'](node());
    await tick();
    expect(fake.matches.end).toHaveBeenCalledWith('kB', 'kA');
    expect(fake.matches.answer).toHaveBeenCalledWith('kA', 'kB', 'in');
    expect(family.get().match).toMatchObject({ seat: 1, sister: 'kA', game: 'rhyme' });
    offB();
  });

  it('she lets a sister in while she asks one: the ask is taken back', async () => {
    const off = await home();
    await family.ask('kB', 'rhyme');
    await tick();
    family.answer('kB', 'in');
    expect(family.get().ask).toBe(null);
    expect(fake.matches.end).toHaveBeenCalledWith('kA', 'kB');
    off();
  });

  it('a round does not end a visit: she stays in her room while a guest is there, and leaves it with her', async () => {
    const off = await home();
    fake.cb['p:kA']({ kA: { t: 1 }, kB: { x: 5, t: 1 } });
    const offRound = family.attach('pA', 'round');
    off();
    family.attach('pA', 'round')();
    expect(fake.knocks.end).not.toHaveBeenCalled();
    expect(fake.presence.where()).toEqual({ room: 'kA' });
    fake.cb['p:kA']({ kA: { t: 1 } });
    expect(fake.presence.where()).toBe(null);
    offRound();
  });
});
