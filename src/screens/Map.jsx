// The town map (PLAN T4.1): one place per zone 0-5 on public/art/map-town.webp. Every place is open: tapping
// one shows its Play button (practice in that place, at her own stage: screen 'play' with { zone }) and its stories
// (title read in Andika, a green check when done; tapping one starts it: screen 'quest'). Stories wait until the
// place's zone is at or below her stage (lib/places.js); until then the place tells a short narrated clue. A place with
// a story she has not finished wears a NEW twinkle badge. In the sky sits the castle of the adventure (screen
// 'adventure'): one tap and she is on her way; it is NEW until she has finished it. Back returns to the Hub.
import { useEffect, useMemo, useState } from 'preact/hooks';
import content from '../gen/content.json';
import stagesData from '../../content/stages.json';
import { useNav } from '../lib/nav.js';
import { profileStore } from '../lib/store.js';
import { say, unlockAudio } from '../lib/audio.js';
import { createLearner } from '../engine/learner.js';
import { readRuns, writeQuestList } from '../engine/quest.js';
import { placeStates } from '../lib/places.js';
import { bandOf } from '../adventure/bands.js';
import { isFinished } from '../adventure/run.js';
import { pieceUrl } from '../adventure/art.js';
import { RoundButton } from '../components/RoundButton.jsx';
import { Icon, Twinkle } from '../components/Icon.jsx';
import { ReadingText } from '../components/reading/ReadingText.jsx';
import { SpeakerIcon } from '../games/GameFrame.jsx';
import '../styles/map.css';

export const meta = { id: 'map', needsProfile: true, timed: true, safeForUpdate: true };

const BASE = import.meta.env.BASE_URL;
const CASTLE = { name: 'Cloud Castle', clue: 'Something is sparkling way up in the clouds…' };
const STAGE_NAMES = stagesData.stages.map((s) => s.name);

export default function TownMap({ items = content.items }) {
  const nav = useNav();
  const id = nav.profileId;
  const store = useMemo(() => profileStore(id), [id]);
  const quests = useMemo(() => items.filter((it) => it.game === 'quest'), [items]);
  const stage = useMemo(() => createLearner({ storage: store, stages: stagesData.stages }).getStage(), [store]);
  const places = useMemo(() => placeStates({ stage, quests, runs: readRuns(store, quests), stageNames: STAGE_NAMES }), [store, stage, quests]);
  const [openZone, setOpenZone] = useState(null); // the place whose quest list is showing

  useEffect(() => {
    writeQuestList(store, items, stage); // the phone's Quests app follows her stage even before she plays
    say('Where shall we go?');
  }, []);

  const back = () => (nav.depth > 1 ? nav.back() : nav.reset('hub'));
  const tapPlace = (p) => {
    unlockAudio();
    setOpenZone(p.zone);
    say(`${p.name}! ${p.stories ? 'Pick a story.' : p.clue}`);
  };
  const open = bandOf(stage) !== null; // its texts begin at the first band; until then the castle tells its clue
  const castleNew = open && !isFinished(store);
  const tapCastle = () => {
    unlockAudio();
    if (open) nav.navigate('adventure');
    else say(`${CASTLE.name}! ${CASTLE.clue}`);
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
            class={`map-place ${p.isNew ? 'is-new' : ''} ${p.nameBelow || p.y - p.h / 2 < 12 ? 'is-top' : ''} ${p.x + p.w / 2 > 90 ? 'is-edge-r' : ''}`}
            style={{ left: `${p.x - p.w / 2}%`, top: `${p.y - p.h / 2}%`, width: `${p.w}%`, height: `${p.h}%` }}>
            <button type="button" class="map-spot" onClick={() => tapPlace(p)} aria-label={`${p.name}${p.isNew ? ', new' : ''}`} />
            <span class="map-tag" aria-hidden="true">
              <span class="map-label">{p.name}</span>
            </span>
            {p.isNew && <span class="map-new" aria-hidden="true"><b>NEW</b><Twinkle size={26} /></span>}
          </div>
        ))}
        <div class={`map-castle ${castleNew ? 'is-new' : ''}`}>
          <img src={pieceUrl('mapCastle')} alt="" draggable={false} />
          <button type="button" class="map-spot" onClick={tapCastle} aria-label={`${CASTLE.name}${castleNew ? ', new' : ''}`} />
          <span class="map-label" aria-hidden="true">{CASTLE.name}</span>
          {castleNew && <span class="map-new" aria-hidden="true"><b>NEW</b><Twinkle size={26} /></span>}
        </div>
      </div>
      {place && (
        <QuestList place={place} onClose={() => setOpenZone(null)}
          onPlay={() => nav.navigate('play', { zone: place.zone })}
          onStart={(q) => nav.navigate('quest', { questId: q.id })} />
      )}
    </main>
  );
}

function QuestList({ place, onClose, onPlay, onStart }) {
  return (
    <div class="map-sheet-wrap" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section class="map-sheet" aria-label={place.name}>
        <header class="map-sheet-head">
          <h2 class="ui-title map-sheet-title">{place.name}</h2>
          <RoundButton icon="close" label="Close" onClick={onClose} />
        </header>
        <button type="button" class="map-play" onClick={onPlay}>
          <PlayMark />
          <span>Play</span>
        </button>
        {!place.stories && <p class="map-quest-none">{place.clue}</p>}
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
          {place.stories && place.quests.length === 0 && <li class="map-quest-none">New stories are on the way!</li>}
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
