// The town map's places (PLAN T4.1): one place per zone 0-5, where it sits on public/art/map-town.webp, and the pure
// open / locked / NEW logic the Map screen and the phone's Quests app share. No storage here: callers pass her stage
// and her saved runs (engine/quest.js readRuns).
//
// Reading gate (PLAN §4 rule 6): a place opens when its zone is at or below her stage, so a quest title she is asked to
// read never sits above her stage. A locked place shows a narrated clue instead of a padlock.

/**
 * x / y: the centre of the building on the map art, w / h its size, all in % of the picture (1800 x 1200).
 * art: what the building is.
 * clue: the narrated line a locked place shows (never a padlock, never "locked").
 */
export const PLACES = [
  { zone: 0, x: 27, y: 75, w: 20, h: 34, art: 'book tower', clue: 'Something is glowing in the book tower…' },
  { zone: 1, x: 27.5, y: 22, w: 19, h: 27, art: 'bun hut', clue: 'Something smells yummy in the bun hut…' },
  { zone: 2, x: 50, y: 51, w: 24, h: 30, art: 'frog pond', clue: 'Something is croaking by the frog pond…' },
  { zone: 3, x: 85.5, y: 50, w: 21, h: 26, art: 'stage', clue: 'Someone is singing a mixed-up song on the stage…' },
  { zone: 4, x: 51.5, y: 15, w: 23, h: 28, art: 'magic school', clue: 'Something goes zap, zap at the magic school…' },
  { zone: 5, x: 71.5, y: 78, w: 23, h: 29, art: 'island shop', clue: 'Snip, snip! Someone is snipping things on the island…' },
];

/** A quest counts as finished once she has finished it one time (replays never take that away). */
export const isQuestFinished = (run) => !!run?.finished;

/** Steps done for the phone row: a finished quest stays full, an unfinished one shows how far she got. */
export function stepsDone(run, total) {
  if (isQuestFinished(run)) return total;
  return Math.max(0, Math.min(total, Number(run?.step) || 0));
}

/** The quests of one zone, in content order. */
export const questsOfZone = (quests, zone) => quests.filter((q) => q.game === 'quest' && q.zone === zone);

/**
 * placeStates({ stage, quests, runs, stageNames? }) -> one entry per place:
 *   { zone, x, y, art, name, open, isNew, clue, quests: [{ id, title, words, done, finished, total }] }
 * open: zone <= stage. isNew: open and at least one of its quests not finished yet. Locked places list no quests.
 */
export function placeStates({ stage, quests, runs = {}, stageNames = [] }) {
  const s = Number.isInteger(stage) ? stage : 0;
  return PLACES.map((p) => {
    const open = p.zone <= s;
    const list = open
      ? questsOfZone(quests, p.zone).map((q) => {
        const total = q.steps.length;
        const run = runs[q.id];
        return { id: q.id, title: q.title, words: q.words, total, done: stepsDone(run, total), finished: isQuestFinished(run) };
      })
      : [];
    return {
      ...p,
      name: stageNames[p.zone] ?? `Zone ${p.zone}`,
      open,
      isNew: open && list.some((q) => !q.finished),
      quests: list,
    };
  });
}

/** The phone's `quests` key: every quest of an open place, [{ id, title, done, total }]. */
export function questRows({ quests, stage, runs = {} }) {
  return placeStates({ stage, quests, runs })
    .filter((p) => p.open)
    .flatMap((p) => p.quests.map(({ id, title, done, total }) => ({ id, title, done, total })));
}
