// DEV ONLY (loaded from main.jsx under import.meta.env.DEV, never in the build). Prepares state for QA:
//   ?seed=2            wipe ws:* and add 2 players (0..4); the first wears the witch outfit (hat headroom check)
//   &pin=0             leave the PIN unset (first-launch setup); default sets PIN 1234
//   &screen=hub        open this screen id (default profiles); &player=2 picks the player (1-based)
//   &over=1            that player's time is used up today
//   &stage=N           her reading stage; &quest=ID&step=N opens that quest at its step N (0 = the first)
//   &adventure=w-river  the adventure, a few steps before that spot, everything before it done (&stage=N picks the texts)
//   &unlock=1          open a needsParent screen without the PIN pad; &sparkles=N sets her sparkles
import { store, profileStore } from './store.js';
import { addProfile, setRecipe } from './profiles.js';
import { setPin } from './pin.js';
import { getSettings } from './settings.js';
import { israelDay } from '../engine/timer.js';
import { createLearner } from '../engine/learner.js';
import { RUN_KEY } from '../engine/quest.js';
import { CHAPTER_1, RUN_KEY as ADVENTURE_KEY } from '../adventure/run.js';
import { chapterOf } from '../adventure/data.js';
import stagesData from '../../content/stages.json';

const LOOKS = [
  { skin: 'cocoa', hair: 'braids', hairColor: 'licorice', outfit: 'witch' },
  { skin: 'pearl', hair: 'buns', hairColor: 'bubblegum', outfit: 'unicorn' },
  { skin: 'golden', hair: 'ponytail', hairColor: 'ginger', outfit: 'popstar' },
  { skin: 'almond', hair: 'bob', hairColor: 'lilac', outfit: 'ballet' },
];
const NAMES = ['Juno', 'Pip', 'Wren', 'Tilly'];

export async function devStart(q) {
  for (const k of store.keys()) store.remove(k);
  store.migrate();
  if (q.get('pin') !== '0') await setPin('1234');
  const n = Math.max(0, Math.min(4, Number(q.get('seed')) || 0));
  const ids = [];
  for (let i = 0; i < n; i++) {
    const p = addProfile(NAMES[i]);
    setRecipe(p.id, { v: 2, face: 'happy', ...LOOKS[i] });
    ids.push(p.id);
  }
  const profileId = ids[(Number(q.get('player')) || 1) - 1] ?? null;
  if (profileId && q.get('over') === '1') {
    const limit = getSettings().dailyLimitMin;
    profileStore(profileId).set('time', { day: israelDay(Date.now()), usedMs: limit * 60000, extraMin: 0, warnedFor: limit, limitedFor: limit });
  }
  if (profileId && q.get('sparkles')) profileStore(profileId).set('sparkles', Number(q.get('sparkles')));
  if (profileId && q.get('stage')) createLearner({ storage: profileStore(profileId), stages: stagesData.stages }).setStage(Number(q.get('stage')));
  const questId = q.get('quest');
  if (profileId && questId && q.get('step')) profileStore(profileId).set(RUN_KEY(questId), { v: 1, step: Number(q.get('step')) });
  const spots = chapterOf(CHAPTER_1).scenes.flatMap((s) => s.spots.map((p) => ({ ...p, scene: s.id })));
  const at = q.get('adventure') ? spots.findIndex((p) => p.id === q.get('adventure')) : -1;
  if (profileId && at >= 0) {
    // the words she made before are filled in by readRun()
    profileStore(profileId).set(ADVENTURE_KEY(CHAPTER_1), { v: 1, scene: spots[at].scene, spot: spots[at - 1]?.id ?? null, made: {}, finished: false });
    return { stack: [{ id: 'hub', params: {} }, { id: 'adventure', params: { x: spots[at].x - 200 } }], profileId, parentUnlocked: false };
  }
  const screen = q.get('screen') || (questId ? 'quest' : 'profiles');
  return { stack: [{ id: screen, params: questId ? { questId } : {} }], profileId, parentUnlocked: q.get('unlock') === '1' };
}
