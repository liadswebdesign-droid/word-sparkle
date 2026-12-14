// "Family play" in the grown-ups area (PLAN T5.1): join or create the family, link each girl on this tablet, show the
// family code again. Behind the parent PIN (Parent is meta.needsParent), so the girls never see a code. The Firebase
// chunk (lib/live.js) loads only when this device has joined or a grown-up taps join/create. Adult-facing copy.
import { useEffect, useState } from 'preact/hooks';
import { isJoined, liveState, loadLive } from '../../lib/live-local.js';
import { formatCode } from '../../lib/live-code.js';
import { getRecipe, listProfiles } from '../../lib/profiles.js';

const REASONS = {
  'bad-code': 'That does not look like a code: it has 12 letters and digits, like ABCD-EFGH-JKMN.',
  'wrong-code': 'No family has that code. Please check it and try again.',
  'wrong-parent-code': 'The family code is right but the parent code is not.',
  offline: 'This tablet is offline. Connect to the internet and try again.',
};

function useLive() {
  const [live, setLive] = useState(null);
  const [status, setStatus] = useState(null);
  const [error, setError] = useState('');
  const load = async () => {
    try {
      const l = (await loadLive()).getLive();
      setLive(l);
      return l;
    } catch {
      setError(REASONS.offline);
      return null;
    }
  };
  useEffect(() => {
    if (isJoined()) load();
  }, []);
  useEffect(() => (live ? live.onStatus(setStatus) : undefined), [live]);
  return { live, status, load, error, setError };
}

function Codes({ codes, onDone }) {
  return (
    <div class="family-codes" role="status">
      <p class="panel-note">Write both codes down now and keep them away from the girls. The parent code is shown only this once.</p>
      <p class="family-code"><span>Family code</span> <strong>{codes.familyCode}</strong></p>
      <p class="panel-note">Type it on each girl’s tablet to add it to the family.</p>
      {codes.parentCode && (
        <>
          <p class="family-code"><span>Parent code</span> <strong>{codes.parentCode}</strong></p>
          <p class="panel-note">Only for a grown-up’s phone or computer: with it, that device can see both girls’ progress.</p>
        </>
      )}
      <button type="button" class="pill-btn primary" onClick={onDone}>I wrote them down</button>
    </div>
  );
}

export function FamilyPanel() {
  const { live, status, load, error, setError } = useLive();
  const [mode, setMode] = useState('view'); // view | join | create | codes | leave
  const [code, setCode] = useState('');
  const [pcode, setPcode] = useState('');
  const [grownUp, setGrownUp] = useState(false);
  const [codes, setCodes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [familyKids, setFamilyKids] = useState({});
  const st = liveState();

  useEffect(() => (live && st?.role === 'kid' ? live.kids.subscribe((k) => setFamilyKids(k || {})) : undefined), [live, st?.role]);

  const run = async (fn) => {
    setBusy(true);
    setError('');
    try {
      const l = live || (await load());
      if (l) await fn(l);
    } catch (e) {
      setError(String(e?.message) === 'offline' ? REASONS.offline : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const join = () => run(async (l) => {
    const r = await l.joinFamily(code, grownUp ? { parentCode: pcode } : {});
    if (!r.ok) return setError(REASONS[r.reason] || REASONS['wrong-code']);
    setMode('view');
    setCode('');
    setPcode('');
    if (r.role === 'kid') await l.syncDevice().catch(() => {});
  });
  const create = (role) => run(async (l) => {
    setCodes(await l.createFamily({ role }));
    setMode('codes');
  });
  const link = (p, kidId) => run(async (l) => {
    await l.publishKid({ profileId: p.id, nick: p.name, recipe: getRecipe(p.id), kidId });
    await l.syncDevice().catch(() => {});
  });

  const head = <h2 class="panel-title">Family play</h2>;
  if (mode === 'codes' && codes) return <section class="panel">{head}<Codes codes={codes} onDone={() => { setCodes(null); setMode('view'); }} /></section>;

  if (!st) {
    return (
      <section class="panel">
        {head}
        <p class="panel-note">Lets the twins play together, each from her own tablet: when both are in their rooms, each sees her sister’s face light up and can knock to visit (her sister taps “come in” or “not now”), buy her a gift with her own sparkles, and send picture messages (ready-made words and stickers, no typing). Only nicknames, looks, rooms and owned pieces are shared; reading progress goes only to a grown-up’s device. Needs the internet; the game itself works without it.</p>
        {error && <p class="confirm-text" role="alert">{error}</p>}
        {mode === 'join' ? (
          <form class="family-form" onSubmit={(e) => { e.preventDefault(); join(); }}>
            <input class="text-input small family-input" value={code} placeholder="ABCD-EFGH-JKMN" aria-label="Family code" autocomplete="off" autocapitalize="characters" spellcheck={false} onInput={(e) => setCode(e.currentTarget.value)} />
            <label class="family-check"><input type="checkbox" checked={grownUp} onChange={(e) => setGrownUp(e.currentTarget.checked)} /> This is a grown-up’s device (needs the parent code)</label>
            {grownUp && <input class="text-input small family-input" value={pcode} placeholder="Parent code" aria-label="Parent code" autocomplete="off" autocapitalize="characters" spellcheck={false} onInput={(e) => setPcode(e.currentTarget.value)} />}
            <div class="row-actions">
              <button type="submit" class="pill-btn primary" disabled={busy || !formatCode(code) || (grownUp && !formatCode(pcode))}>Join</button>
              <button type="button" class="pill-btn" onClick={() => { setMode('view'); setError(''); }}>Cancel</button>
            </div>
          </form>
        ) : mode === 'create' ? (
          <div>
            <p class="panel-note">Create the family once, on any one device. Which device is this?</p>
            <div class="row-actions">
              <button type="button" class="pill-btn primary" disabled={busy} onClick={() => create('kid')}>A girl’s tablet</button>
              <button type="button" class="pill-btn primary" disabled={busy} onClick={() => create('parent')}>A grown-up’s phone or computer</button>
              <button type="button" class="pill-btn" onClick={() => setMode('view')}>Cancel</button>
            </div>
          </div>
        ) : (
          <div class="row-actions">
            <button type="button" class="pill-btn primary" onClick={() => setMode('join')}>Join with a family code</button>
            <button type="button" class="pill-btn" onClick={() => setMode('create')}>Create a new family</button>
          </div>
        )}
      </section>
    );
  }

  const linked = new Set(Object.values(st.kids));
  const others = Object.entries(familyKids).filter(([k]) => !linked.has(k));
  return (
    <section class="panel">
      {head}
      <p class="panel-note">
        {st.role === 'parent' ? 'This is a grown-up’s device in the family. It can read both girls’ progress.' : 'This tablet is in the family.'}{' '}
        {status ? (status.connected ? 'Online.' : 'Offline: everything waits and is sent later.') : 'Connecting…'}
      </p>
      {error && <p class="confirm-text" role="alert">{error}</p>}
      {st.role === 'kid' && (
        <ul class="family-kids" role="list">
          {listProfiles().map((p) => (
            <li key={p.id} class="row-actions">
              <span class="family-kid">{p.name}</span>
              {st.kids[p.id] ? (
                <span class="panel-note family-on">plays with the family</span>
              ) : (
                <>
                  <button type="button" class="pill-btn primary" disabled={busy} onClick={() => link(p)}>Add {p.name} to family play</button>
                  {others.map(([kidId, k]) => (
                    <button key={kidId} type="button" class="pill-btn" disabled={busy} onClick={() => link(p, kidId)}>She is {k.nick} from another tablet</button>
                  ))}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <div class="row-actions">
        {st.code && (showCode ? <span class="family-code"><strong>{st.code}</strong></span> : <button type="button" class="pill-btn" onClick={() => setShowCode(true)}>Show the family code</button>)}
        {st.role === 'parent' && (
          <button type="button" class="pill-btn" disabled={busy} onClick={() => run(async (l) => { setCodes({ familyCode: st.code, ...(await l.addParentCode()) }); setMode('codes'); })}>New parent code</button>
        )}
        {mode === 'leave' ? (
          <>
            <span class="confirm-text">Take this device out of the family? Progress on this tablet stays.</span>
            <button type="button" class="pill-btn" onClick={() => setMode('view')}>Stay</button>
            <button type="button" class="pill-btn danger" disabled={busy} onClick={() => run(async (l) => { await l.leaveFamily(); setMode('view'); })}>Leave</button>
          </>
        ) : (
          <button type="button" class="pill-btn" onClick={() => setMode('leave')}>Leave the family</button>
        )}
      </div>
    </section>
  );
}
