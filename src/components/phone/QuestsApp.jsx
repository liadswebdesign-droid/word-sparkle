// Quests: collection cards like "0/10" (STYLE.md 5.4: a row of gold twinkles, filled for done). Reads
// profileStore(id).get('quests') = [{ id, title, done, total }] when the quest runner (T4.1) writes it; until then,
// three placeholder collections at 0.
import { say } from '../../lib/audio.js';
import { profileStore } from '../../lib/store.js';
import { Twinkle } from '../Icon.jsx';

const PLACEHOLDERS = [
  { id: 'words', title: 'Magic Words', done: 0, total: 10 },
  { id: 'outfits', title: 'Sparkly Outfits', done: 0, total: 10 },
  { id: 'pets', title: 'Pet Friends', done: 0, total: 6 },
];
const TINTS = ['var(--c-lemon-100)', 'var(--c-peach-100)', 'var(--c-mint-100)', 'var(--c-sky-100)'];

export function questList(profileId) {
  const q = profileStore(profileId).get('quests', null);
  const ok = Array.isArray(q) ? q.filter((x) => x && typeof x.title === 'string' && Number.isFinite(x.total) && x.total > 0) : [];
  return ok.length ? ok.map((x) => ({ ...x, done: Math.max(0, Math.min(x.total, Number(x.done) || 0)) })) : PLACEHOLDERS;
}

export function QuestsApp({ profileId }) {
  const quests = questList(profileId);
  return (
    <ul class="quest-list">
      {quests.map((q, n) => (
        <li key={q.id ?? q.title}>
          <button type="button" class="quest-card" style={{ '--tint': TINTS[n % TINTS.length] }}
            onClick={() => say(`${q.title}. ${q.done} out of ${q.total}.`)}>
            <span class="quest-pic" aria-hidden="true"><Twinkle size={44} /></span>
            <span class="quest-title">{q.title}</span>
            <span class="quest-count">{q.done}/{q.total}</span>
            <span class="quest-row" aria-hidden="true">
              {Array.from({ length: Math.min(q.total, 10) }, (_, i) => (
                <Twinkle key={i} size={22} class={i < Math.min(q.done, 10) ? '' : 'is-empty'} />
              ))}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
