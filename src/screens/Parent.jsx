// Grown-ups area, behind the PIN (meta.needsParent). Now: today's play time with +10 / +15 per girl, the daily
// limit, players (add / rename / delete with a second confirm) and change PIN. The progress charts (PLAN T6.1) go in
// the section marked "Progress (coming soon)". Adult-facing copy; a girl's minutes are shown here only.
import { useState } from 'preact/hooks';
import { useNav } from '../lib/nav.js';
import { RoundButton } from '../components/RoundButton.jsx';
import { AvatarImg } from '../components/AvatarImg.jsx';
import { PinFlow } from './ParentGate.jsx';
import { DAILY_LIMIT_ON, LIMIT_OPTIONS, getSettings, saveSettings } from '../lib/settings.js';
import { NAME_MAX, canAddProfile, deleteProfile, getRecipe, listProfiles, renameProfile } from '../lib/profiles.js';
import { extendToday, timeToday } from '../lib/useDailyTimer.js';
import { resetPlacement } from './Placement.jsx';
import { FamilyPanel } from '../components/parent/FamilyPanel.jsx';
import { MusicPanel } from '../components/parent/MusicPanel.jsx';
import { VoicePanel } from '../components/parent/VoicePanel.jsx';
import '../styles/parent.css';

export const meta = { id: 'parent', needsParent: true };

const EXTRA = [10, 15];

function PlayerRow({ p, focus, onChange, onRedo }) {
  const [mode, setMode] = useState('view'); // view | rename | confirm | redo
  const [name, setName] = useState(p.name);
  const t = timeToday(p.id);
  const used = Math.round(t.usedMin);
  return (
    <li class={`player-row ${focus ? 'is-focus' : ''}`}>
      <span class="player-face" aria-hidden="true">
        <AvatarImg recipe={getRecipe(p.id)} expr="happy" size={96} lazy />
      </span>
      {mode === 'rename' ? (
        <form
          class="player-main row-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (renameProfile(p.id, name)) {
              setMode('view');
              onChange();
            }
          }}
        >
          <input class="text-input small" value={name} maxLength={NAME_MAX} aria-label="New nickname" onInput={(e) => setName(e.currentTarget.value)} />
          <button type="submit" class="pill-btn primary">Save</button>
          <button type="button" class="pill-btn" onClick={() => { setName(p.name); setMode('view'); }}>Cancel</button>
        </form>
      ) : mode === 'confirm' ? (
        <div class="player-main">
          <p class="confirm-text">Delete {p.name} and all her progress? This cannot be undone.</p>
          <div class="row-actions">
            <button type="button" class="pill-btn" onClick={() => setMode('view')}>Keep {p.name}</button>
            <button type="button" class="pill-btn danger" onClick={() => { deleteProfile(p.id); onChange(); }}>Delete</button>
          </div>
        </div>
      ) : mode === 'redo' ? (
        <div class="player-main">
          <p class="confirm-text">Run the Muddler’s test again for {p.name}? It sets her starting stage again. Her words and progress stay.</p>
          <div class="row-actions">
            <button type="button" class="pill-btn" onClick={() => setMode('view')}>Cancel</button>
            <button type="button" class="pill-btn primary" onClick={() => onRedo(p.id)}>Start the test</button>
          </div>
        </div>
      ) : (
        <div class="player-main">
          <p class="player-name">{p.name}</p>
          <p class="player-time">Played today: {used}{DAILY_LIMIT_ON ? ` of ${t.limitMin}` : ''} min</p>
          <div class="row-actions">
            {DAILY_LIMIT_ON && EXTRA.map((m) => (
              <button key={m} type="button" class="pill-btn primary" aria-label={`Add ${m} minutes today for ${p.name}`} onClick={() => { extendToday(p.id, m); onChange(); }}>+{m} min</button>
            ))}
            <button type="button" class="pill-btn" onClick={() => setMode('rename')}>Rename</button>
            <button type="button" class="pill-btn" onClick={() => setMode('redo')}>Redo the Muddler’s test</button>
            <button type="button" class="pill-btn" onClick={() => setMode('confirm')}>Delete</button>
          </div>
        </div>
      )}
    </li>
  );
}

export default function Parent() {
  const nav = useNav();
  const [, setRev] = useState(0);
  const refresh = () => setRev((n) => n + 1);
  const [changingPin, setChangingPin] = useState(false);
  const [pinDone, setPinDone] = useState(false);
  const { dailyLimitMin, soundOn } = getSettings();
  const players = listProfiles();
  // Forgets only the placement result (not her learner history); Placement sets her stage again, then Play starts.
  const redoTest = (id) => {
    resetPlacement(id);
    nav.navigate('placement', { profileId: id });
  };

  if (changingPin) {
    return <PinFlow start="set" heading="Change the PIN" onDone={() => { setChangingPin(false); setPinDone(true); }} onCancel={() => setChangingPin(false)} />;
  }

  return (
    <main class="screen-fill parent-screen">
      <RoundButton class="corner-tl" icon="back" label="Back" onClick={nav.back} />
      <h1 class="ui-title parent-title">Grown-ups</h1>
      <div class="parent-grid">
        <section class="panel">
          <h2 class="panel-title">Players and today’s play time</h2>
          {players.length ? (
            <ul class="player-list" role="list">
              {players.map((p) => <PlayerRow key={p.id} p={p} focus={p.id === nav.profileId} onChange={refresh} onRedo={redoTest} />)}
            </ul>
          ) : (
            <p class="panel-note">No players yet.</p>
          )}
          {canAddProfile() && (
            <button type="button" class="pill-btn add-btn" onClick={() => nav.navigate('add-player')}>Add a player</button>
          )}
        </section>

        <div class="parent-col">
          <section class="panel">
            <h2 class="panel-title">Daily limit</h2>
            <p class="panel-note">
              {DAILY_LIMIT_ON ? 'Active play only; paused when the tablet is idle or the game is closed.' : 'Off for now: the girls can play as long as they like. Minutes are still counted.'}
            </p>
            {DAILY_LIMIT_ON && <div class="seg" role="radiogroup" aria-label="Daily limit in minutes">
              {LIMIT_OPTIONS.map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={m === dailyLimitMin}
                  class={`seg-btn ${m === dailyLimitMin ? 'is-on' : ''}`}
                  onClick={() => { saveSettings({ dailyLimitMin: m }); refresh(); }}
                >
                  {m} min
                </button>
              ))}
            </div>}
          </section>

          <section class="panel">
            <h2 class="panel-title">Sounds</h2>
            <p class="panel-note">Game sound effects only. The voice that reads and praises is not affected.</p>
            <div class="seg" role="radiogroup" aria-label="Sound effects">
              {[[true, 'On'], [false, 'Off']].map(([v, label]) => (
                <button
                  key={label}
                  type="button"
                  role="radio"
                  aria-checked={v === soundOn}
                  class={`seg-btn ${v === soundOn ? 'is-on' : ''}`}
                  onClick={() => { saveSettings({ soundOn: v }); refresh(); }}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          <MusicPanel />

          <VoicePanel />

          <section class="panel">
            <h2 class="panel-title">Parent PIN</h2>
            {pinDone && <p class="panel-note" role="status">The new PIN is saved.</p>}
            <button type="button" class="pill-btn" onClick={() => { setPinDone(false); setChangingPin(true); }}>Change PIN</button>
          </section>

          <FamilyPanel />

          {/* T6.1: per-girl charts by day / week / month from engine/history.js go here. */}
          <section class="panel panel-soon">
            <h2 class="panel-title">Progress (coming soon)</h2>
          </section>
        </div>
      </div>
    </main>
  );
}
