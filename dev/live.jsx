// Dev-only page (not in the build): drive lib/live.js against the local emulators, two windows at a time.
//   npm run emulators            (terminal 1: auth + database emulators, needs Java)
//   npm run dev:live             (terminal 2: vite with VITE_LIVE_EMULATOR=127.0.0.1)
//   open /dev/live.html?nick=Star in one window and /dev/live.html?nick=Moon in another with separate storage
//   (two Chrome profiles, or localhost in one and 127.0.0.1 in the other: each gets its own anonymous uid).
// window.__live exposes the client and a log for measuring: sent[x] = Date.now() when this window moved to x,
// seen[x] = Date.now() when it first saw another avatar at x. Both windows share the machine clock.
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { loadLive } from '../src/lib/live-local.js';
import { defaultRecipeV2 } from '../src/avatar/recipe.js';

const q = new URLSearchParams(location.search);
const NICK = q.get('nick') || 'Star';
const log = { sent: {}, seen: {} };

function Harness() {
  const [live, setLive] = useState(null);
  const [status, setStatus] = useState({});
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [kids, setKids] = useState({});
  const [room, setRoom] = useState(null);
  const [others, setOthers] = useState({});
  const [me, setMe] = useState({ x: 300, y: 560 });

  useEffect(() => {
    loadLive().then((m) => {
      const l = m.getLive();
      window.__live = { live: l, log, NICK };
      setLive(l);
    });
  }, []);
  useEffect(() => (live ? live.onStatus(setStatus) : undefined), [live]);
  useEffect(() => (live && status.joined && status.role === 'kid' ? live.kids.subscribe((k) => setKids(k || {})) : undefined), [live, status.joined]);
  const myKid = Object.values(status.kids || {})[0];
  useEffect(() => {
    if (!live || !room) return undefined;
    return live.presence.subscribe(room, (p) => {
      const o = Object.fromEntries(Object.entries(p).filter(([k]) => k !== myKid));
      for (const v of Object.values(o)) if (!(v.x in log.seen)) log.seen[v.x] = Date.now();
      setOthers(o);
    });
  }, [live, room, myKid]);

  const move = (x, y = me.y) => {
    log.sent[x] = Date.now();
    setMe({ x, y });
    live.presence.move({ x, y });
  };
  window.__move = move;
  window.__letIn = (guestKid) => live.knocks.answer(myKid, guestKid, 'in'); // the host side of the knock, by hand
  const enter = async (roomKid) => {
    // T5.2: a sister's room needs her "come in" first (knocks/{host}/{guest}/ans = 'in'); this harness only knocks
    if (roomKid !== myKid) await live.knocks.knock(roomKid, myKid).catch(() => {});
    await live.presence.enter(roomKid, { kidId: myKid, x: me.x, y: me.y, expr: 'happy', recipe: { ...defaultRecipeV2, outfit: NICK === 'Moon' ? 'witch' : 'popstar' } });
    setRoom(roomKid);
  };

  if (!live) return <p>Loading the live chunk…</p>;
  return (
    <main style="font: 16px system-ui; padding: 12px">
      <p data-status>
        {NICK} · uid {status.uid?.slice(0, 6)} · {status.joined ? `joined as ${status.role}` : 'not joined'} · {status.connected ? 'online' : 'offline'} · room {room ? kids[room]?.nick : '-'}
      </p>
      {!status.joined && (
        <p>
          <button onClick={async () => { const c = await live.createFamily({ role: 'kid' }); setMsg(`family code ${c.familyCode}`); }}>Create family</button>{' '}
          <input value={code} placeholder="family code" onInput={(e) => setCode(e.currentTarget.value)} />{' '}
          <button onClick={async () => setMsg(JSON.stringify(await live.joinFamily(code)))}>Join</button>
        </p>
      )}
      {status.joined && !myKid && <button onClick={() => live.publishKid({ profileId: `dev-${NICK}`, nick: NICK, recipe: defaultRecipeV2 })}>Publish {NICK}</button>}
      {myKid && Object.entries(kids).map(([k, v]) => <button key={k} onClick={() => enter(k)}>Enter {v.nick}’s room</button>)}
      {room && <button onClick={async () => { await live.presence.leave(); setRoom(null); }}>Leave room</button>}
      <p data-msg>{msg}</p>
      <div
        data-room
        style="position: relative; width: 1000px; height: 625px; background: #f4ecff; border: 2px solid #c9b3ee"
        onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); room && move(Math.round(e.clientX - r.left), Math.round(e.clientY - r.top)); }}
      >
        {room && <Dot x={me.x} y={me.y} label={`${NICK} (me)`} color="#7a4fd0" />}
        {Object.entries(others).map(([k, p]) => <Dot key={k} x={p.x} y={p.y} label={kids[k]?.nick || k} color="#e0457b" />)}
      </div>
    </main>
  );
}
const Dot = ({ x, y, label, color }) => (
  <div style={`position: absolute; left: ${x - 14}px; top: ${y - 14}px; width: 28px; height: 28px; border-radius: 50%; background: ${color}; transition: left 80ms linear, top 80ms linear`}>
    <span style="position: absolute; top: 30px; left: -20px; white-space: nowrap; font-size: 13px">{label}</span>
  </div>
);
render(<Harness />, document.getElementById('app'));
