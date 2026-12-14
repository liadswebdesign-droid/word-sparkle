// The room steps (docs/escape-quests.md "Quest formats") behind one component, so the quest screen needs a single
// branch:
//   if (isEscapeStep(c.type)) body = <EscapeStep key={...} c={c} quest={quest} onResult={onResult} hint={run.hint} onNext={show} />;
// c is engine/quest.js current(): item (the part: a find, a recipe line, a hunt leg; or the step), part / parts,
// world (bag, room, what happened in it).
import { Explore } from './Explore.jsx';
import { Lock, CodeLock } from './Lock.jsx';
import { UseItem } from './UseItem.jsx';
import { FollowDirections } from './FollowDirections.jsx';
import { Go } from './Go.jsx';
import { Suspect } from './Suspect.jsx';
import { Recipe } from './Recipe.jsx';

export const ESCAPE_STEP_UI = {
  explore: Explore, lock: Lock, 'use-item': UseItem, 'follow-directions': FollowDirections, code: CodeLock,
  go: Go, suspect: Suspect, recipe: Recipe,
};
export const isEscapeStep = (type) => Object.hasOwn(ESCAPE_STEP_UI, type);

export function EscapeStep({ c, quest, onResult, hint, onNext }) {
  const Step = ESCAPE_STEP_UI[c.type];
  return Step ? <Step c={c} quest={quest} onResult={onResult} hint={hint} onNext={onNext} /> : null;
}
