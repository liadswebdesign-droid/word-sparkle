// The way home at the very end: the Wind sleeps and sinks like a pillow, and everybody sits on it; the town comes up from
// below. Then a piece of an old map falls out of the sky, onto the Muddler's head.
//   <Home recipe={recipe} map over />     map: the piece is falling; over: the end screen stands in front, with her and the
//                                         Muddler in it, so only the town, the sky and the piece of map stay here
import { AvatarImg } from '../components/AvatarImg.jsx';
import { artUrl, petUrl, pieceUrl, windUrl } from './art.js';

export function Home({ recipe, map, over }) {
  return (
    <div class="adv-home" aria-hidden="true">
      <img class="adv-home-town" src={artUrl('scene-town')} alt="" draggable={false} />
      {[0, 1, 2, 3, 4].map((i) => <img key={i} class="adv-home-cloud" style={{ '--i': i }} src={pieceUrl('puff-soft')} alt="" width={190 + (i % 3) * 60} draggable={false} />)}
      {over && <img class="adv-map-found" src={pieceUrl('mapPiece')} alt="" draggable={false} />}
      {!over && <div class="adv-raft">
        <img class="adv-raft-unicorn" src={artUrl('char-unicorn')} alt="" draggable={false} />
        <span class="adv-raft-her"><AvatarImg recipe={recipe} expr="giggle" size={230} /></span>
        <span class="adv-raft-muddler">
          <img src={artUrl('char-muddler')} alt="" draggable={false} />
          {map && <img class="adv-map-piece" src={pieceUrl('mapPiece')} alt="" draggable={false} />}
        </span>
        <img class="adv-raft-pet" src={petUrl(recipe?.pet)} alt="" draggable={false} />
        <img class="adv-raft-wind" src={windUrl('asleep')} alt="" draggable={false} />
      </div>}
    </div>
  );
}
