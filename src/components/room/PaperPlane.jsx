// The way into a new adventure chapter from her room: a paper plane sails in and lands under the top buttons, where it
// covers nothing. It stays until she taps it, or until the chapter was started some other way (the map).
import { useEffect } from 'preact/hooks';
import { say, unlockAudio } from '../../lib/audio.js';
import { play } from '../../lib/sfx.js';
import { createLearner } from '../../engine/learner.js';
import { bandOf } from '../../adventure/bands.js';
import { isStarted } from '../../adventure/run.js';
import { pieceUrl } from '../../adventure/art.js';
import { Twinkle } from '../Icon.jsx';
import stagesData from '../../../content/stages.json';

export const PLANE_LINE = 'Look! A paper plane! Tap it!';
const LAND_MS = 2300; // styles/hub.css hub-plane-in

/** Is there a chapter she has never opened, with texts she can read? */
export const planeWaits = (store) => !isStarted(store) && bandOf(createLearner({ storage: store, stages: stagesData.stages }).getStage()) !== null;

export function PaperPlane({ onOpen }) {
  useEffect(() => {
    const t = setTimeout(() => { play('pop'); say(PLANE_LINE); }, LAND_MS);
    return () => clearTimeout(t);
  }, []);
  return (
    <button type="button" class="hub-plane" aria-label="A paper plane" onClick={() => { unlockAudio(); play('adv-whoosh'); onOpen(); }}>
      <img src={pieceUrl('plane')} alt="" draggable={false} />
      <Twinkle size={30} />
    </button>
  );
}
