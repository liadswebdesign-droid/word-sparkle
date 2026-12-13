// Dev-only page for the route-C image avatar (T1.4). A part picker plus a grid of random combos.
import { render } from 'preact';
import { useState } from 'preact/hooks';
import '../src/styles/tokens.css';
import { AvatarImg } from '../src/components/AvatarImg.jsx';
import { defaultRecipeV2, PARTS_V2 } from '../src/avatar/recipe.js';

const FIELDS = { skin: 'skins', hair: 'hairs', hairColor: 'hairColors', outfit: 'outfits', face: 'faces' };
const rnd = (list, i) => list[(i * 7919 + list.length * 13) % list.length];

function Page() {
  const [r, setR] = useState(defaultRecipeV2);
  const combos = Array.from({ length: 12 }, (_, i) => ({
    v: 2, skin: rnd(PARTS_V2.skins, i), hair: rnd(PARTS_V2.hairs, i * 3 + 1), hairColor: rnd(PARTS_V2.hairColors, i * 5 + 2),
    outfit: rnd(PARTS_V2.outfits, i * 2 + 3), face: rnd(PARTS_V2.faces, i),
  }));
  return (
    <main style="font-family: sans-serif; padding: 64px 16px 16px; background: #FFF4FA">
      <div style="display:flex; gap:24px; align-items:flex-start">
        <AvatarImg recipe={r} size={480} title="picked avatar" />
        <div>
          {Object.entries(FIELDS).map(([field, key]) => (
            <p key={field}>
              <b>{field}</b>{' '}
              {PARTS_V2[key].map((id) => (
                <button key={id} onClick={() => setR({ ...r, [field]: id })} style={{ fontWeight: r[field] === id ? 700 : 400 }}>{id}</button>
              ))}
            </p>
          ))}
          <pre>{JSON.stringify(r)}</pre>
        </div>
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:8px; margin-top:16px">
        {combos.map((c, i) => <AvatarImg key={i} recipe={c} size={260} lazy title={`combo ${i}`} />)}
      </div>
    </main>
  );
}

render(<Page />, document.getElementById('app'));
