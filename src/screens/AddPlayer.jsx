// Grown-ups add a player: a short nickname only (PLAN constraint 10: no full names), then a random cute first look
// (lib/profiles.js randomRecipe); the Closet lets her restyle it. Behind the parent PIN.
import { useState } from 'preact/hooks';
import { useNav } from '../lib/nav.js';
import { RoundButton } from '../components/RoundButton.jsx';
import { NAME_MAX, addProfile, canAddProfile, cleanName } from '../lib/profiles.js';
import '../styles/parent.css';

export const meta = { id: 'add-player', needsParent: true };

export default function AddPlayer() {
  const nav = useNav();
  const [name, setName] = useState('');
  const full = !canAddProfile();
  const save = (e) => {
    e.preventDefault();
    if (addProfile(name)) nav.back();
  };
  return (
    <main class="screen-fill parent-screen add-screen">
      <RoundButton class="corner-tl" icon="back" label="Back" onClick={nav.back} />
      <form class="panel add-panel" onSubmit={save}>
        <h1 class="ui-title">Add a player</h1>
        {full ? (
          <p class="gate-sub">This tablet already has 4 players. Delete one in Grown-ups first.</p>
        ) : (
          <>
            <label class="field-label" for="nick">Nickname (a short one, not a full name)</label>
            <input
              id="nick"
              class="text-input"
              value={name}
              maxLength={NAME_MAX}
              autocomplete="off"
              spellcheck={false}
              ref={(el) => el && !el.dataset.focused && ((el.dataset.focused = '1'), el.focus())}
              onInput={(e) => setName(e.currentTarget.value)}
            />
            <p class="field-help">She gets a surprise look, and can change it in the closet.</p>
            <button type="submit" class="big-btn" disabled={!cleanName(name)}>Save</button>
          </>
        )}
      </form>
    </main>
  );
}
