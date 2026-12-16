// The word games' data (PLAN T5.4 INTERFACES: words, pictures, rhymes, gardens, parts). A dynamic import, so the word
// list is its own chunk and only a girl who opens the games downloads it into memory.
//
// THE ONE PLACE the file is named: `npm run content` writes it to src/gen/play.json. The unit tests use fixture.json, a
// small list of the same shape.
const importData = () => import('../gen/play.json');

let loading = null;

/** loadPlayData() -> Promise<data>. Loaded once; a failed load is forgotten, so the next call tries again. */
export function loadPlayData() {
  loading ??= importData().then((m) => m.default ?? m).catch((e) => {
    loading = null;
    throw e;
  });
  return loading;
}
