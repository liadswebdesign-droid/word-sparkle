# Reading content

`npm run content` (also run by `dev` and `build`) reads every `*.json` file under this folder except the four data
files below, validates each item against its game's fields (table at the end), tags each reading item with the decodability tagger (`scripts/tagger.mjs`) and writes
`src/gen/content.json`. **The build fails** when an item reads above its zone's stage or a word cannot be tagged; the
error lists the words.

## Data files

| File | What it holds |
|---|---|
| `stages.json` | Stages 0–11 (BP-A zones): UFLI lesson range, graphemes and features introduced, heart words, flash words, WCPM target, source. Zone N is stage N. |
| `word-overrides.json` | Words whose spelling reads at the wrong stage (ow /ou/, ea /ĕ/, soft g, …) or that no segmentation fits. `{ word, stage, comment }`, comment required. |
| `names.json` | Story names. They are narrated, never decoded, and tag as stage 0. A capitalised word in mid-sentence that is not listed fails the build. |
| `scramble-blocklist.json` | `rude` strings a Scramble Tiles order may never contain, `real` words it may never spell (the build adds every real word used in content/). |

Not item files either: `story.md` (the Muddler storyline the quests follow).

## Item files

Any other `.json` file here (subfolders allowed), shaped `{ "items": [ ... ] }`. One item:

```json
{ "id": "z1-rp-a-red-cap", "zone": 1, "kind": "real", "game": "read-pick", "src": "new", "text": "a red cap", "pictures": ["🧢", "🎩", "👒"], "picture": "🧢", "pattern": "short-a" }
```

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Unique across all files. Used by the learner and the daily record. |
| `zone` | yes | 0–11. The item must read at this stage or lower. |
| `kind` | yes | `real` (real words, sentences, passages), `nonsense` ("alien" words: decoded only, heart words and overrides do not apply), `heart` (a heart word), `meaning` (a meaning choice: homophones, jokes, riddles). |
| `game` | yes | Which screen plays it; one of the games in the table at the end, which also says which fields each game needs. |
| `text` | per game | What the child reads. Tagged word by word; the item's stage is the highest stage over every read field. |
| `choices` | per game | Answer options shown as reading. Each is tagged too. |
| `answer` | per game | Must be one of `choices` (scramble: the word; joke: the pun word, found in `text`). |
| `src` | no | Where the item comes from: `bank-<A-L>-<row>` (a bank in research_notes/…/wordplay_content.md) or `new`. Every zone, message and quest item carries one. |
| `pattern` | no | The phonics pattern the item practises (e.g. `a_e`, `sh`, `heart:said`); the learner tracks mastery per pattern. |

Writing rules the tagger enforces:
- Numbers are written as words ("two", not "2").
- Names go in `names.json`.
- Capitals and punctuation do not change a word's stage; a capital in mid-sentence marks a name.
- Contractions are read by their parts (`isn't` = is + n't, stage 10); `'s` reads with `-s` (stage 1). The dialogue
  contractions below are heart words instead.
- Titles are written in sentence case ("Fix the song"): a capital in mid-title would be taken for a name.
- In `hear-pick` only, a single lower-case letter is a letter-sound tile and reads at the stage its letter is taught.

## Output

`src/gen/content.json` = `{ items: [ { ...item, stage, words: [{ word, stage, via, graphemes, tricky }], graphemes?, tricky? } ] }`.
`words` are the item's main read field: `text`, the answer (`hear-pick`, `hink-pink`, `scramble`), the `title`
(`quest`), or all sentences (`silly`). `graphemes` and `tricky` sit on the item itself when that field is one word;
`hintLadder()` in `src/engine/learner.js` reads them (hint 1 glows `tricky`, hint 2 lights `graphemes` one by one).
Two games get extra output fields:
- `chain` keeps `words` as its list of strings and adds `wordGraphemes` (one grapheme list per word).
- `scramble` adds `tiles`: the answer's spelling tiles in a safe scrambled order (`spellingTiles()` then
  `scrambleOrder()` in `scripts/content-lib.mjs`). A digraph is one tile (`sh`, `ck`); a split digraph gives its
  vowel plus a final `e` tile ("cake" → c a k e); an ending loses its dash (`ing`). The order never spells the word
  itself, a blocklisted string or any real word in the content. Joining the tiles in the right order gives `answer`.

## Game items (planner, 2026-12-13): the contract between content, games, phone and placement

Every item also carries `game`, which picks the screen that plays it. Fields marked *narrated* are spoken by the
companion and are NOT tagged (any words allowed); everything the child reads is tagged as above.

| `game` | Fields | How it plays |
|---|---|---|
| `read-pick` | `text` (word, sentence or short passage), `pictures` (2–4 emoji), `picture` (the right emoji); a passage may give `questions` [{ `say` (*narrated*), `pictures`, `picture` }] instead | She reads `text`, taps the matching picture. Pictures are emoji: offline, free, no art. |
| `hear-pick` | `say` (*narrated*: the word spoken), `choices` (printed words differing from `answer` by one grapheme; `kind: heart` probes are exempt), `answer` | "Which one says /ship/?" She picks the printed word. Works for nonsense ("alien") words too. |
| `trap` | `text` with one `___` for the gap, `choices`, `answer`, `oops` (*narrated*: `{ "<wrong choice>": "<what happens>" }`, one line per wrong choice) | Trap words (was/saw, of/off) and homophones (their/there/they're). Wrong pick shows the literal consequence (`oops`, *narrated*). |
| `chain` | `words` (3–6 words, one grapheme changed per step, all tagged), `pictures?` | Word ladder: build each next word by swapping one tile. |
| `scramble` | `answer` (word), `picture` (emoji), `chain` (id of a `chain` item that starts with `answer`, played next) | Tiles are the word's graphemes (digraphs share a tile); the build writes them to `tiles`, already scrambled. Must not scramble into a real or rude word. |
| `hink-pink` | `say` (*narrated* clue), `choices`, `answer` (a rhyming pair like "big pig"; spelled alike from the first vowel) | Rhyme warm-up. |
| `joke` | `text` (the joke, read), `answer` (the pun word), `meanings` (two *narrated* meanings), `pictures` (two emoji, one per meaning), `explain?` (*narrated*: why it is funny) | Read joke → "What are the two meanings?" → tap both picture cards. Explain step narrated. |
| `riddle` | `text` ("I am…" riddle, read), `choices`, `answer`, `explain?` (*narrated*) | Riddle Door. |
| `silly` | `sentences` (2–3, tagged), `silly` (index of the silly one), `explain` (*narrated*) | Silly Sentence Spotter. |
| `message` | `from` (`friend-1`..`friend-3`, `unicorn`, `muddler`), `text`, `reply?` `{ choices, answer }`, `reward?` (sparkles) | A phone text from a friend. |
| `chat` | `text`, `live` (its phrase id in `src/lib/live-ids.json`), `picture` (emoji) | A preset phrase one twin sends the other (PLAN T5.2, `src/lib/chat.js`). Offered to a sender at or above its stage; a reader below it sees the picture and hears it. |
| `quest` | `steps` (ordered list; each an item id or a story step, see "Quest steps" below), `title` (tagged), `payoff?` `{ speaker, say }` (*narrated*), `reward?` | A 3–5-minute story played on the town map (screen `quest`, `src/engine/quest.js`). |

Emoji fields (`pictures`, `picture`) must hold emoji, never words. An unknown `game` fails the build.

**Typed answers.** In `hear-pick`, `scramble`, `trap`, `riddle` and `hink-pink` she types the answer on the app's own
letter keyboard when it is one word of two letters or more, or a pair for `hink-pink` (`src/lib/typed.js`); the table
above describes the tap version, which plays the rest: single letters, nonsense, placement probes and phrases. `choices`
is still needed: hint 2 of `riddle` and `hink-pink` shows it as cards to read, and `trap` finds its `oops` line by it. A
new `hear-pick` answer must be looked up for homophones in `src/components/typing/homophones.json` (a test fails until
it is there).

## Quest steps (T4.1, 2026-12-14)

A quest's `steps` are played in order by `src/engine/quest.js` (screen `src/screens/Quest.jsx`). Each step is either an
item id string or a story-step object. Story steps that ask her to read are tagged like items: the quest's stage is the
highest stage over its `title` and every story step's `text` and `choices`, so **the build fails on a step above the
quest's zone** (the error names the step field, e.g. `[in steps[3].text]`). Item-id steps must name an existing,
non-quest item at or below the quest's zone. A quest written as item ids only still builds.

| Step | Fields | How it plays |
|---|---|---|
| item id (`"z1-sc-hat"`) | — | A **minigame** step: the item plays in its own game, exactly as in Play (same hint ladder, same result). A scramble's chain is NOT played after it automatically; list it as the next step. |
| `dialogue` | `speaker` (`unicorn`, `muddler`, `friend-1`..`friend-3`; art `public/art/char-<speaker>.webp`), `say` (*narrated*) | A character speaks; the line is narrated and shown in a bubble (never tagged, any words). Not recorded. |
| `read-sign` | `text` (the sign, tagged), `pictures` (2–4 emoji), `picture`, `say?` (*narrated* prompt) | She reads a sign the Muddler moved (tap a word to hear it) and taps where it goes. |
| `pick-object` | `text` (what to find, e.g. "the hen", tagged), `pictures` (2–4 emoji), `picture`, `say?` (*narrated* prompt) | "Find it!": she reads the note and taps that thing among objects scattered in a little scene. |
| `magic-word` | `say` (*narrated*: what should happen, never the word itself), `target` (an emoji or a character id), `choices` (2–3 single words, tagged), `answer`, `effects` (`{ word: effect }`, the answer must have one), `oops?` (*narrated* line per wrong word) | Word-spells: she reads the spell cards and taps the one that does what was asked. Every card does what it says: the right one makes it happen; a wrong one plays its own effect (the world reacts), then the hint ladder. |

Effects (`EFFECTS` in `scripts/content-lib.mjs`, drawn as `quest-fx-<name>` in `src/styles/quest.css`): `steam`, `hop`,
`spin`, `pop`, `sleep`, `squash`, `tip`, `glow`, `wobble`, `shake`, `grow`, `shrink`. A choice with no effect wobbles.

Every story step may also carry `pattern` (the learner tracks it) and `id` (lower-case, dashes; default its index).
The build gives every story step `id` = `<quest id>#<step id or index>` (what the learner and the daily record count), and
reading steps get `kind: "real"`, `stage`, `words` (for `text`, or the answer of a magic-word, which also gets
`choiceWords`) and, for one word, `graphemes` / `tricky` for the hint ladder. Write each quest to follow `story.md`:
open with `dialogue`, mix story and minigame steps (6–10 in all), and end with a Muddler `payoff`.

Her progress is stored per quest under `quest-run:<quest id>` (`{ v, step, finished, completions, reward }`); a reload
resumes at the first unfinished step. The phone's Quests app reads `quests` = `[{ id, title, done, total }]` (the
quests of every map place open at her stage), rewritten whenever a run advances or the map opens. The town map's places
(zone → building, clue) live in `src/lib/places.js`; a place opens when its zone is at or below her stage.

Characters (names are placeholders until the girls choose, D5; real names go only in `names.json`): `unicorn`
(companion), `muddler`, `friend-1`..`friend-3` (the pop-star trio, art `public/art/char-friend-N.webp`).

Contractions (planner decision 2026-12-13): `I'm`, `don't`, `can't`, `you're`, `I'll` are heart words at stage 3 so
dialogue reads naturally; `it's` and `let's` already read at stage 1 (it/let + `'s`), so they are not listed as heart
words (a heart entry would raise them to 3). Every other contraction stays stage 10.

## Room steps (2026-12-14; design: `docs/escape-quests.md` "Quest formats")

Every quest has a `format`: `show`, `hunt`, `escape`, `detective`, `errand` or `recipe` (`QUEST_FORMATS`); the
tests check that all six appear and that no two neighbours on the map share one. A quest with room steps also
declares `rooms` and `things`. The build checks every field below and fails on a reading field above the quest's
zone, a hotspot or room id that does not exist, missing art, or a thing used before it is in her bag (the build
walks the bag in step order, counting what explore finds, codes, locks, follow-directions, suspects, recipes and
hunts give).

- `rooms: { <id>: { art, counter?, hotspots } }`: `art` = `public/art/<art>.webp` (a 3:2 room or scene picture: it
  is drawn full-screen as the story background, bottom-anchored, and the hotspots lie over it); `counter` =
  `{ x1, x2, y }` (a shelf line in %, optional); `hotspots` (2–12) = `{ id, pic (emoji) | art (public/art name:
  `prop-*`, `char-*`, `furn-*`), x, y (0–100, % of the picture), size? (0.5–2.5), name (*narrated*), peek? (emoji
  or "muddler": pops out on a wrong tap), oops? (*narrated*) }`. Keep hotspots in the safe band (wall/shelf y 35–58,
  floor y 72–82, x 26–70) so the companion, avatar, note and bag never cover them.
- `things: { <id>: { pic (emoji), art? (painted, drawn instead of pic), name (*narrated*) } }`: what goes in her bag.

| Step | Fields (`say` is always *narrated*) |
|---|---|
| `lock` | `lock` (`door`, `chest`, `gate`, `curtain`), `say`, `text` (the sign, tagged), `answer` (one word), `behind?` (room id: she walks into it; or a character: shown when it opens), `gives?`. **Spell**: `text` has exactly one `___`, `picture?`; the build adds `tiles` (scrambled, never a real or rude word). **Password**: `choices` (2–3 single words incl. `answer`), `oops?` per wrong choice. |
| `explore` | `room`, `say?`, `finds` (1–4): `{ id, text (tagged), at (hotspot), gives? (thing), fx? (an effect: the prop performs; `glow` stays on), focus? (a word of text to glow at hint 1), say? }`; distinct ids and `at`. A find with `fx` is a show cue card. |
| `use-item` | `room`, `say?`, `text` (tagged), `thing` (in her bag), `at` (hotspot), `becomes?` (emoji), `oops?` (`{ hotspot: line }`). |
| `follow-directions` | `room`, `say?`, `text` (tagged), `taps` (2–3 distinct hotspots, in order), `gives?`. |
| `code` | `lock`, `say?`, `text` (the code note, tagged), `order` (2–4 distinct emoji), `pictures` (≤5, includes all of `order`), `gives?`. |
| `go` | `say?`, `room?`, `chase?` (true: the Muddler runs on from each right way), `legs` (1–3): `{ id, text (the clue, tagged), answer (a way id), ways (2–3): [{ id, pic \| art \| to (picture), to? (room id: she walks into it), name (*narrated*), oops? (*narrated*), dir? (left/right/up/down arrow) }], focus?, say? }`, `gives?`. |
| `suspect` | `say?`, `text` (the clues, tagged), `suspects` (2–4): `[{ id, pic \| art, name (*narrated*), oops? (*narrated*: which clue it does not fit) }]`, `answer`, `explain?` (*narrated*: the silly mix-up), `gives?`. |
| `recipe` | `room`, `say?`, `bowl` (hotspot), `lines` (1–4): `{ id, text (tagged), at (a hotspot, not the bowl, distinct), oops? ({ hotspot: line }), focus?, say? }`, `gives?` (given when the last line is done). |

`magic-word` may also carry `art` (a painted picture of its target, drawn instead of the emoji).

Each find (`explore`), line (`recipe`) and leg (`go`) is its own reading decision with id
`<quest>#<step id>.<part id>`; every other room step is one decision `<quest>#<step id>`. The run stores `part` beside
`step`; the world (`{ bag, found, placed, opened, used, fx, solved, room }`) is rebuilt from the content by
`worldAt()` in `src/engine/quest.js`, never stored. `room` is the room she is in: a room step's `room`, a lock's
`behind` room once it opens, or a hunt way's `to`; the quest screen draws it as the background.

## The adventure (`content/adventure/` → `src/gen/adventure.json`)

Not items: this folder has its own build, `scripts/adventure-lib.mjs`, called by `npm run content`. The app gets
`{ words: { <w>: { a, does, pic, art?, oops?, stage, graphemes? } }, chapters: [chapter] }`. Three files:

- **`words.json`, the spell book.** `{ w, a, does, pic, art?, oops? }`. `w` = what she types, small letters and no space
  (`teddybear`); `a` = how it is said, with its article (`a teddy bear`, `some milk`); `does` = what it is good for
  (`cross`, `eat`, `light`, `climb`, `fly`, `open`, `warm`, `play`, `sleep`; `[]` = just a funny thing); `pic` = one
  emoji of version 13 or older; `art` = a file in `public/art` (left out of the build, and counted, while it is not there);
  `oops` = what happens when she makes it where it does not help. `oops` is said before "But `<not>`". Be generous in
  `does`: whatever a seven-year-old can argue for should work. A word the tagger can not read gets stage 11.
- **`chapter1.json`, the chapter.** `{ id, title, scenes: [{ id, mode: run | fly, dark?, spots }] }`. Spots by `type`:
  - `talk`: `lines: [{ who: muddler | unicorn | wind | bear | plane, say }]`.
  - `spell`: `needs`, `say` (*narrated*), `clue` and `ideas` (three words) per band, `not` (goes on after "But ", so it
    starts small), `done` (*narrated*). The build adds `clueWords` per band (tagged).
  - `puzzle`: `kind` (`clues`, `code`, `route`), `say`, `done`, `bands: { 2, 5, 8: { variants: [4 or more] } }`, for
    `clues` also `silly: [{ pic, say }]` (what sits in a wrong tree). The build copies `say` and `silly` into each band.
- **`levels1.json`, the levels** (engine): `{ id, scenes: { <scene>: { spots: { <spot id>: x }, … } } }`. Merged in as
  `scene.level` and `spot.x`. While the file is missing the chapter is written without levels and the build says so.

The bands are 2, 5 and 8 (`src/adventure/bands.js`): what she *reads* (`clue`, `ideas`, the texts in a puzzle) exists once
per band. What she *hears* does not.

Puzzle variants (the rule next to each text is the same thing as data; the kinds of rules stand on top of each file):

| `kind` | Variant | Rules in |
|---|---|---|
| `clues` | `trees: [{ color, tall?, on, n }]` (4, 6, 8), `clues: [{ text, rule }]` (2, 3, 4) | `src/adventure/puzzles/clues-logic.js` |
| `code` | `key: [[sign, letter]]`, `solved?: [{ word, signs }]`, `rule?: { shift, back }`, `door: [sign]`, `answer`, `pic`, `text` | `…/code-logic.js` |
| `route` | `map: { cols, rows, start, goal, clouds, things: [{ id, at }], cards }`, `rules: [{ text, rule }]` | `…/route-logic.js` |

Things and signs need a picture in `src/adventure/puzzles/names.js`. Look at them with `npm run dev`, then
`/dev/puzzles.html?kind=route&band=8&v=2`.

The build fails on: a text above its band; an idea above its band, not in the spell book or not doing what the spot needs;
a need with fewer than 10 words, or fewer than 4 at stage 2; `say`, `not` or a clue that names an accepted answer; more
than two sentences said at once (a one-word cry does not count); a word twice, or without a picture; three ideas with the
same picture; a puzzle without exactly one answer, with a clue or rule that changes nothing, or whose words and rule do
not speak of the same things; fewer than 4 variants; a spot without an `x` once the levels exist.
