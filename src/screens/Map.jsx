// The town map (PLAN T4.1): one place per zone 0-5 on public/art/map-town.webp. A place is open when its zone is at
// or below her stage (lib/places.js); an open place with a quest she has not finished wears a NEW twinkle badge; a
// locked place shows a short narrated clue instead of a padlock. Tapping an open place lists its quests (title read
// in Andika, a green check when done); tapping one starts it (screen 'quest'). Back returns to the Hub.
import { useEffect, useMemo, useState } from 'preact/hooks';
import content from '../gen/content.json';
import stagesData from '../../content/stages.json';
import { useNav } from '../lib/nav.js';
import { profileStore } from '../lib/store.js';
import { say, unlockAudio } from '../lib/audio.js';
import { createLearner } from '../engine/learner.js';
import { readRuns, writeQuestList } from '../engine/quest.js';
import { placeStates } from '../lib/places.js';
import { RoundButton } from '../components/RoundButton.jsx';
import { Icon, Twinkle } from '../components/Icon.jsx';
import { ReadingText } from '../components/reading/ReadingText.jsx';
import { SpeakerIcon } from '../games/GameFrame.jsx';
import '../styles/map.css';

export const meta = { id: 'map', needsProfile: true, timed: true, safeForUpdate: true };

const BASE = import.meta.env.BASE_URL;
const STAGE_NAMES = stagesData.stages.map((s) => s.name);

export default function TownMap({ items = content.items }) {
  const nav = useNav();
  const id = nav.profileId;
  const store = useMemo(() => profileStore(id), [id]);
  const quests = useMemo(() => items.filter((it) => it.game === 'quest'), [items]);
  const stage = useMemo(() => createLearner({ storage: store, stages: stagesData.stages }).getStage(), [store]);
  const places = useMemo(() => placeStates({ stage, quests, runs: readRuns(store, quests), stageNames: STAGE_NAMES }), [store, stage, quests]);
  const [openZone, setOpenZone] = useState(null); // the place whose quest list is showing
  const [clue, setClue] = useState(null); // the locked place whose clue was just tapped

  useEffect(() => {
    writeQuestList(store, items, stage); // the phone's Quests app follows her stage even before she plays
    say('Where shall we go?');
  }, []);

  const back = () => (nav.depth > 1 ? nav.back() : nav.reset('hub'));
  const tapPlace = (p) => {
    unlockAudio();
    if (!p.open) {
      setClue(p.zone);
      say(p.clue);
      return;
    }
    setClue(null);
    setOpenZone(p.zone);
    say(`${p.name}! Pick a story.`);
  };
  const place = places.find((p) => p.zone === openZone);

  return (
    <main class="screen-fill map-screen">
      <RoundButton class="corner-tl" icon="back" label="Back" onClick={back} />
      <img class="map-backdrop" src={`${BASE}art/map-town.webp`} alt="" aria-hidden="true" draggable={false} />
      <div class="map-board">
        <img class="map-art" src={`${BASE}art/map-town.webp`} alt="" width="1800" height="1200" draggable={false} />
        {places.map((p) => (
          // the name sits in the empty space above the building (below it at the top edge); NEW rides the roof corner
          <div key={p.zone} data-zone={p.zone}
            class={`map-place ${p.open ? 'is-open' : 'is-locked'} ${p.isNew ? 'is-new' : ''} ${p.y - p.h / 2 < 12 ? 'is-top' : ''} ${p.x + p.w / 2 > 90 ? 'is-edge-r' : ''} ${clue === p.zone ? 'is-told' : ''}`}
            style={{ left: `${p.x - p.w / 2}%`, top: `${p.y - p.h / 2}%`, width: `${p.w}%`, height: `${p.h}%` }}>
            <button type="button" class="map-spot" onClick={() => tapPlace(p)}
              aria-label={p.open ? `${p.name}${p.isNew ? ', new' : ''}` : p.clue}>
              {/* the pale look is a baked picture (art/pipeline/perf_art.py), not a backdrop-filter, and the swirl turns
                  outside the masked mist: a live filter under a turning swirl was redrawn on every frame */}
              {!p.open && <span class="map-mist" aria-hidden="true" style={{ '--mist': `url(${BASE}art/map-mist-${p.zone}.webp)` }} />}
              {!p.open && <span class="map-swirl-box" aria-hidden="true"><Swirl zone={p.zone} fade={swirlFade(p)} /></span>}
            </button>
            <span class="map-tag" aria-hidden="true">
              {p.open ? <span class="map-label">{p.name}</span> : clue === p.zone && <span class="map-clue">{p.clue}</span>}
            </span>
            {p.isNew && <span class="map-new" aria-hidden="true"><b>NEW</b><Twinkle size={26} /></span>}
          </div>
        ))}
      </div>
      {place && (
        <QuestList place={place} onClose={() => setOpenZone(null)}
          onStart={(q) => nav.navigate('quest', { questId: q.id })} />
      )}
    </main>
  );
}

function QuestList({ place, onClose, onStart }) {
  return (
    <div class="map-sheet-wrap" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section class="map-sheet" aria-label={place.name}>
        <header class="map-sheet-head">
          <h2 class="ui-title map-sheet-title">{place.name}</h2>
          <RoundButton icon="close" label="Close" onClick={onClose} />
        </header>
        <ul class="map-quests">
          {place.quests.map((q) => (
            <li key={q.id} class={`map-quest ${q.finished ? 'is-done' : ''}`}>
              <button type="button" class="map-quest-hear" aria-label="Hear it" onClick={() => say(q.title)}>
                <SpeakerIcon size={28} />
              </button>
              <button type="button" class="map-quest-go" onClick={() => onStart(q)} aria-label={q.title}>
                <ReadingText text={q.title} words={q.words} still size="lg" />
                <span class="map-quest-mark" aria-hidden="true">
                  {q.finished ? <Icon name="check" size={34} /> : q.done > 0 ? <Twinkle size={30} /> : <PlayMark />}
                </span>
              </button>
            </li>
          ))}
          {place.quests.length === 0 && <li class="map-quest-none">New stories are on the way!</li>}
        </ul>
      </section>
    </div>
  );
}

function PlayMark() {
  return (
    <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M11 7.5v17a1.5 1.5 0 0 0 2.3 1.3l13-8.5a1.5 1.5 0 0 0 0-2.6l-13-8.5A1.5 1.5 0 0 0 11 7.5z"
        fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
    </svg>
  );
}

// The mist fades out from 62 % of its half-size (an ellipse) to its edge. The swirl turns, so its own fade is the circle
// of the same area, in viewBox units (the 100-unit square is drawn at 86 % of the mist's shorter side).
const swirlFade = (p) => {
  const w = p.w * 18, h = p.h * 12; // the place on the 1800 x 1200 map
  return (50 * Math.sqrt(w * h)) / (0.86 * Math.min(w, h));
};

// The Muddler's jumble round a locked place (STYLE.md 6.3): a slow lilac swirl, never a padlock.
function Swirl({ zone, fade }) {
  const id = `map-fade-${zone}`;
  return (
    <svg class="map-swirl" viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <radialGradient id={`${id}-g`} cx="50" cy="50" r={fade} gradientUnits="userSpaceOnUse">
          <stop offset="0.62" stop-color="#fff" />
          <stop offset="1" stop-color="#fff" stop-opacity="0" />
        </radialGradient>
        <mask id={id} maskUnits="userSpaceOnUse" x="-50" y="-50" width="200" height="200">
          <rect x="-50" y="-50" width="200" height="200" fill={`url(#${id}-g)`} />
        </mask>
      </defs>
      <g mask={`url(#${id})`}>
      <path d="M50 50c0-6 9-6 9 0 0 10-17 10-17 0 0-15 25-15 25 0 0 20-33 20-33 0 0-25 41-25 41 0"
        fill="none" stroke="var(--c-lilac-300)" stroke-width="5" stroke-linecap="round" opacity="0.85" />
      <path d="M50 50c0 6-9 6-9 0 0-10 17-10 17 0 0 15-25 15-25 0 0-20 33-20 33 0"
        fill="none" stroke="var(--c-cloud)" stroke-width="3" stroke-linecap="round" opacity="0.9" />
      </g>
    </svg>
  );
}
