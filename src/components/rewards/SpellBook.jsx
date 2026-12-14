// The spell book (PLAN T4.2): in her room, a strip of the action words she has MASTERED (jump, hop, spin, nap...).
// She taps one: it is said out loud and her avatar does it. Only mastered words appear, so nothing here is above her
// stage and nothing is greyed out or counted. Empty: a calm picture and one spoken line, no "missing" slots.
import { useEffect } from 'preact/hooks';
import { say } from '../../lib/audio.js';
import { Icon } from '../Icon.jsx';
import { RewardIcon } from './RewardIcons.jsx';
import '../../styles/rewards.css';

export function SpellBook({ spells, onCast, onClose }) {
  useEffect(() => { if (!spells.length) say('Words you learn become spells!'); }, []);
  return (
    <div class="spell-book" role="region" aria-label="Spell book">
      <button type="button" class="round-btn spell-close" aria-label="Close the spell book" onClick={onClose}><Icon name="close" size={36} /></button>
      <div class="spell-strip">
        {spells.length === 0 && (
          <span class="spell-empty" aria-hidden="true"><RewardIcon name="book" size={64} /></span>
        )}
        {spells.map((s) => (
          <button key={s.word} type="button" class="spell-tile" aria-label={`Cast ${s.word}`} onClick={() => onCast(s)}>
            <span class="spell-word">{s.word}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
