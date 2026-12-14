// "Voice" in the grown-ups area: the recorded voices (lib/voice.js) or the tablet's own voice for everything (a
// fallback if a recording ever sounds wrong). Same seg-button look as the Sounds and Music panels. Default: recorded.
import { useState } from 'preact/hooks';
import { getSettings, saveSettings } from '../../lib/settings.js';
import { hush } from '../../lib/audio.js';

export function VoicePanel() {
  const [, bump] = useState(0);
  const { voice } = getSettings();
  const change = (v) => {
    hush();
    saveSettings({ voice: v });
    bump((n) => n + 1);
  };
  return (
    <section class="panel">
      <h2 class="panel-title">Voice</h2>
      <p class="panel-note">Recorded: the storyteller, the unicorn and the Muddler each have their own voice. Device: the tablet's built-in voice reads everything.</p>
      <div class="seg" role="radiogroup" aria-label="Voice">
        {[['recorded', 'Recorded'], ['device', 'Device']].map(([v, label]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={v === voice}
            class={`seg-btn ${v === voice ? 'is-on' : ''}`}
            onClick={() => change(v)}
          >
            {label}
          </button>
        ))}
      </div>
    </section>
  );
}
