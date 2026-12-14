// "Background music" in the grown-ups area: an On/Off switch and a three-step volume (lib/music.js). Adult-facing
// copy. Uses the same seg-button look as the Sounds panel in screens/Parent.jsx. Default: on, quiet.
import { useState } from 'preact/hooks';
import { MUSIC_VOLUMES, getSettings, saveSettings } from '../../lib/settings.js';
import { refreshMusic } from '../../lib/music.js';

const VOLUME_LABEL = { softer: 'Softer', quiet: 'Quiet', louder: 'Louder' };

export function MusicPanel() {
  const [, bump] = useState(0);
  const { musicOn, musicVolume } = getSettings();
  const change = (patch) => {
    saveSettings(patch);
    refreshMusic();
    bump((n) => n + 1);
  };
  return (
    <section class="panel">
      <h2 class="panel-title">Background music</h2>
      <p class="panel-note">Soft, quiet music while the girls play. It is always lower while the voice speaks, and it is silent on this grown-ups area and at rest time.</p>
      <div class="seg" role="radiogroup" aria-label="Background music">
        {[[true, 'On'], [false, 'Off']].map(([v, label]) => (
          <button
            key={label}
            type="button"
            role="radio"
            aria-checked={v === musicOn}
            class={`seg-btn ${v === musicOn ? 'is-on' : ''}`}
            onClick={() => change({ musicOn: v })}
          >
            {label}
          </button>
        ))}
      </div>
      <div class="seg" role="radiogroup" aria-label="Music volume" style={{ marginTop: '0.6rem', opacity: musicOn ? 1 : 0.5 }}>
        {MUSIC_VOLUMES.map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={v === musicVolume}
            class={`seg-btn ${v === musicVolume ? 'is-on' : ''}`}
            disabled={!musicOn}
            onClick={() => change({ musicVolume: v })}
          >
            {VOLUME_LABEL[v]}
          </button>
        ))}
      </div>
    </section>
  );
}
