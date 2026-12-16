// A word game on two tablets (PLAN T5.4d): joins one createMatch (src/play/match.js) to the wire (lib/live.js matches, as
// lib/family.js hands it over). Pure of Firebase and of the DOM, so the tests run it over a fake wire.
//
//   const live = joinMatch(game, { data, stage, seed, seen, seat, wire });
//                                   wire = { watch(cb(node | null)) -> off, send(move) -> Promise, end() }
//   await live.ready                both girls have dealt, or the sister is gone
//   live.m                          the match; her seat is live.seat (the girl who asked is 0)
//   live.play(move)                 her move: played here and sent -> the full move, or null if the rules refused it
//   await live.next()               the sister's next move, now in live.m.state -> true; false = she is gone
//   live.gone                       she left, closed her tablet or lost the line, and nothing of hers waits to be shown
//   live.onGone(cb) -> off          the moment it becomes so while nobody waits in next()
//   live.friendSits()               the Unicorn takes her seat: the round goes on from the same log, here alone
//   live.leave()                    her part is over: the match goes off the server
//
// ORDER. Move numbers are strict, so seat 1 deals only once seat 0's deal is in. The sister's moves wait in `inbox` until
// the screen asks for them: one that lands while this tablet still shows the last word never changes what is on it.
// GONE. The match node disappears (her tablet's onDisconnect, or her leave), this tablet's own line drops (Firebase then runs
// our onDisconnect here at once), or a move is refused by either side (two versions of the game). A match that is gone never
// comes back: each tablet finishes the round with the Unicorn.
import { createMatch } from '../play/match.js';

export function joinMatch(game, { data, stage, seed, seen, seat, wire }) {
  const m = createMatch(game, { seed, data, seen, seats: [0, 1].map((i) => (i === seat ? { stage } : {})) });
  const inbox = new Map(); // n -> the sister's move, arrived and not yet taken
  let lost = false;
  let friend = false;
  let wake = null; // next() is waiting
  const goneSubs = new Set();
  let setReady;
  const ready = new Promise((done) => { setReady = done; });
  let off = () => {};

  const dealt = () => m.log.length >= 2;
  const isGone = () => lost && !inbox.has(m.log.length);
  function lose() {
    if (lost) return;
    lost = true;
    off();
    wire.end();
    setReady();
    if (wake) wake();
    else if (isGone()) goneSubs.forEach((cb) => cb());
  }
  const send = (move) => wire.send(move).catch(lose);

  /** The next waiting move goes into the match. A refused one ends it: the tablets would never agree again. */
  function take() {
    const n = m.log.length;
    const move = inbox.get(n);
    inbox.delete(n);
    if (m.receive(move)) {
      if (m.over) { // she has the whole round: nothing is left to carry
        lost = true;
        off();
        wire.end();
      }
      return true;
    }
    inbox.clear();
    lose();
    return false;
  }

  function deal() {
    if (lost || dealt()) return;
    if (seat === 0 || m.log.length === 1) m.start().forEach(send);
    if (!dealt() && inbox.has(m.log.length) && take()) deal();
    if (dealt()) setReady();
  }

  function arrived(node) {
    if (lost) return;
    if (!node) return void lose();
    node.moves.forEach((move, n) => { if (n >= m.log.length && !inbox.has(n)) inbox.set(n, move); });
    deal();
    if (wake && inbox.has(m.log.length)) wake();
  }
  off = wire.watch(arrived);
  if (lost) off();
  deal();

  return {
    m, seat, ready,
    get gone() { return isGone(); },
    onGone: (cb) => (goneSubs.add(cb), () => goneSubs.delete(cb)),
    play(move) {
      const full = m.play(seat, move);
      if (full && !lost) send(full);
      return full;
    },
    async next() {
      if (friend) return false;
      if (!inbox.has(m.log.length) && !lost) {
        await new Promise((done) => { wake = done; });
        wake = null;
      }
      return inbox.has(m.log.length) && take();
    },
    friendSits() {
      friend = true;
      m.friendSits(1 - seat, stage);
      m.start(); // in case she went before she dealt
    },
    leave() {
      if (lost) return;
      lost = true;
      off();
      wire.end();
      setReady();
    },
  };
}
