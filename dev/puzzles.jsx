// Dev-only page (not in the build): the adventure's logic puzzles with the real chapter (npm run content first).
//   /dev/puzzles.html?kind=clues|code|route&band=2|5|8&v=0..3    one variant; &clean=1 hides the links
// window.advResults: what onResult got; window.advVariant: the data of the variant on screen (QA solves it from there).
import { render } from 'preact';
import { useState } from 'preact/hooks';
import '@fontsource/andika/latin-400.css';
import '@fontsource/fredoka/latin-600.css';
import '../src/styles/app.css';
import adventure from '../src/gen/adventure.json';
import { BANDS } from '../src/adventure/bands.js';
import { PUZZLES } from '../src/adventure/puzzles/index.js';
import { PlayerContext } from '../src/games/GameFrame.jsx';
import { defaultRecipeV2 } from '../src/avatar/recipe.js';

const q = new URLSearchParams(location.search);
const kind = PUZZLES[q.get('kind')] ? q.get('kind') : 'clues';
const band = BANDS.includes(Number(q.get('band'))) ? Number(q.get('band')) : BANDS[0];
const v = Number(q.get('v') ?? 0);
const spot = adventure.chapters[0].scenes.flatMap((s) => s.spots).find((s) => s.kind === kind);
const data = spot.bands[band];
const Puzzle = PUZZLES[kind];
const player = { recipe: { ...defaultRecipeV2, outfit: 'witch' }, isKnown: () => false, isReal: () => false };
window.advResults = [];
window.advVariant = data.variants[v];

function Page() {
  const [log, setLog] = useState([]);
  const note = (x) => setLog((l) => [...l, x]);
  const link = (k, b, n) => `?kind=${k}&band=${b}&v=${n}`;
  return (
    <PlayerContext.Provider value={player}>
      <div class="dev-box">
        <Puzzle data={data} seed={v} band={band} player={player} onResult={(r) => { window.advResults.push(r); note(JSON.stringify(r)); }} onNext={() => note('next')} />
      </div>
      {!q.has('clean') && (
        <nav class="dev-bar">
          {Object.keys(PUZZLES).flatMap((k) => BANDS.map((b) => <a key={k + b} href={link(k, b, 0)} class={k === kind && b === band ? 'is-on' : ''}>{k} {b}</a>))}
          {data.variants.map((_, n) => <a key={n} href={link(kind, band, n)} class={n === v ? 'is-on' : ''}>v{n}</a>)}
          {log.length > 0 && <code>{log.join(' | ')}</code>}
        </nav>
      )}
    </PlayerContext.Provider>
  );
}
render(<Page />, document.getElementById('app'));
