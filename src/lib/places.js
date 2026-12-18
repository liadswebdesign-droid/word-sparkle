// The town map's places (PLAN T4.1): one place per zone 0-5, where it sits on public/art/map-town.webp, and the pure
// stories / NEW logic the Map screen and the phone's Quests app share. No storage here: callers pass her stage
// and her saved runs (engine/quest.js readRuns).
//
// Every place is open to every girl (LiaD, 2026-12-16): its practice games (`games`) are played at her own stage. Only
// its stories wait, because their text is fixed (reading gate, PLAN §4 rule 6): they show once the place's zone is at or
// below her stage, so a quest title she is asked to read never sits above it. Until then the place tells its clue.

/**
 * x / y: the centre of the building on the map art, w / h its size, all in % of the picture (1800 x 1200).
 * nameBelow: the name sits under the building (the magic school's name fills the space above the pond).
 * art: what the building is.
 * games: the practice games played there (lib/session.js `games`), so each place feels different.
 * clue: the narrated line a place shows while its stories wait (never a padlock, never "locked").
 */
export const PLACES = [
  { zone: 0, x: 27, y: 75, w: 20, h: 34, art: 'book tower', games: ['read-pick', 'chain', 'riddle'], clue: 'Something is glowing in the book tower…' },
  { zone: 1, x: 27.5, y: 22, w: 19, h: 27, art: 'bun hut', games: ['read-pick', 'hear-pick', 'scramble'], clue: 'Something smells yummy in the bun hut…' },
  { zone: 2, x: 50, y: 51, w: 24, h: 30, nameBelow: true, art: 'frog pond', games: ['read-pick', 'joke', 'silly', 'riddle', 'hink-pink'], clue: 'Something is croaking by the frog pond…' },
  { zone: 3, x: 85.5, y: 50, w: 21, h: 26, art: 'stage', games: ['hear-pick', 'hink-pink', 'chain'], clue: 'Someone is singing a mixed-up song on the stage…' },
  { zone: 4, x: 51.5, y: 15, w: 23, h: 28, art: 'magic school', games: ['read-pick', 'scramble', 'trap'], clue: 'Something goes zap, zap at the magic school…' },
  { zone: 5, x: 71.5, y: 78, w: 23, h: 29, art: 'island shop', games: ['read-pick', 'riddle', 'trap'], clue: 'Snip, snip! Someone is snipping things on the island…' },
];

/** A quest counts as finished once she has finished it one time (replays never take that away). */
export const isQuestFinished = (run) => !!run?.finished;

/** Steps done for the phone row: a finished quest stays full, an unfinished one shows how far she got. */
export function stepsDone(run, total) {
  if (isQuestFinished(run)) return total;
  return Math.max(0, Math.min(total, Number(run?.step) || 0));
}

/** Has she begun this quest (a step done, or ever finished)? */
const isStarted = (run) => isQuestFinished(run) || run?.step > 0 || run?.part > 0;

/** The quests of one zone, in content order. */
export const questsOfZone = (quests, zone) => quests.filter((q) => q.game === 'quest' && q.zone === zone);

/**
 * placeStates({ stage, quests, runs, stageNames? }) -> one entry per place:
 *   { zone, x, y, art, games, name, stories, isNew, clue, quests: [{ id, title, words, done, finished, total }] }
 * stories: zone <= stage, or she has already begun one there: a story she has is never taken away when her stage goes
 * quietly back (learner.js). isNew: at least one of its stories is not finished yet. Before that a place lists no quests.
 */
export function placeStates({ stage, quests, runs = {}, stageNames = [] }) {
  const s = Number.isInteger(stage) ? stage : 0;
  return PLACES.map((p) => {
    const list = questsOfZone(quests, p.zone)
      .filter((q) => p.zone <= s || isStarted(runs[q.id]))
      .map((q) => {
        const total = q.steps.length;
        const run = runs[q.id];
        return { id: q.id, title: q.title, words: q.words, total, done: stepsDone(run, total), finished: isQuestFinished(run) };
      });
    const stories = p.zone <= s || list.length > 0;
    return {
      ...p,
      name: stageNames[p.zone] ?? `Zone ${p.zone}`,
      stories,
      isNew: list.some((q) => !q.finished),
      quests: list,
    };
  });
}

/** The phone's `quests` key: every story ready for her, [{ id, title, done, total }]. */
export function questRows({ quests, stage, runs = {} }) {
  return placeStates({ stage, quests, runs })
    .flatMap((p) => p.quests.map(({ id, title, done, total }) => ({ id, title, done, total })));
}
