// The word games' data (PLAN T5.4 INTERFACES: words, pictures, rhymes, gardens, parts). A dynamic import, so the word
// list is its own chunk and only a girl who opens the games downloads it into memory.
//
// THE ONE PLACE the file is named: `npm run content` writes the real list to src/gen/play.json. Until that build step is
// merged this points at a small fixture of the same shape; switching is this one line ('../gen/play.json').
const importData = () => import('./fixture.json');

let loading = null;

/** loadPlayData() -> Promise<data>. Loaded once; a failed load is forgotten, so the next call tries again. */
export function loadPlayData() {
  loading ??= importData().then((m) => m.default ?? m).catch((e) => {
    loading = null;
    throw e;
  });
  return loading;
}
