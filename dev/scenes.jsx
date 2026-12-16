// Every place, every action and every "who" of Silly Sentence Swap as a scene, to judge new parts by eye.
//   dev/scenes.html            places (with a cat)      ?of=did  actions      ?of=who  who      &w=160  width of a scene
import { render } from 'preact';
import { loadPlayData } from '../src/play/data.js';
import { SillyScene } from '../src/components/play/SillyScene.jsx';
import '@fontsource/andika/latin-400.css';
import '@fontsource/fredoka/latin-600.css';
import '../src/styles/app.css';
import '../src/styles/together.css';
import '../src/styles/wordgames.css';

const q = new URLSearchParams(location.search);
const of = q.get('of') ?? 'where';
const w = Number(q.get('w') ?? 190);
const { parts } = await loadPlayData();
const base = { who: parts.who.find((p) => p.text === 'The cat'), did: parts.did.find((p) => p.text === 'ran'), where: parts.where.find((p) => p.text === 'in a box') };
render(
  <div class="play-screen" style={{ position: 'static', containerType: 'normal', display: 'flex', flexWrap: 'wrap', gap: '10px', padding: '10px' }}>
    {parts[of].map((p) => {
      const x = { ...base, [of]: p };
      return <div key={p.id} style={{ width: `${w}px`, font: '15px Andika' }}><div style={{ height: `${w / 0.86}px` }}><SillyScene {...x} play={q.get('play') ?? undefined} /></div>{p.s} {p.text}</div>;
    })}
  </div>, document.getElementById('app'));
