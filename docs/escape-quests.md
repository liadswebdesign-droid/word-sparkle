# Quest formats (2026-12-14)

The twelve quests of zones 0–5 come in six formats. In every format reading is the only way forward: every door,
way, clue and recipe line is a sentence or word she reads, and the world reacting is the reward for reading it.
The quest's `format` field names its format; the map never puts two of the same format in a row.

## The rules (same as every reading decision in the game)

- **Reading gate.** Everything she must read (notes, cue cards, clues, signs, codes, password words, spell answers,
  recipe lines, hunt clues) is tagged by the content build and must be at or below the quest's zone. Narrated lines
  (`say`, hotspot `name`/`oops`, way and suspect names, `explain`) are free.
- **Solvable only by reading.** Every picture is a real, plausible choice; the text says which one. A wrong tap
  never reveals the answer and never costs anything.
- **Wrong taps make the world react.** The Muddler pops out of the bag giggling, a door blows her back, the crab
  says "but I am red!". Then the normal 3-step hint ladder (look again → sound it out → we read it together).
- **No timers, no losing, no red X.** No comparing the twins, no brand names anywhere (art prompts included).
- **Short.** 2–4 minutes, 6–10 steps, 6–11 reading decisions; 1–2 minigame items per quest where they fit the story.
- **The room is the screen.** A room step's room picture is the story background itself (`SceneBg art`), with the
  painted props (`public/art/prop-*.webp`) laid over it; the note hangs at the top, the bag sits at the bottom.

## The six formats

**Show night** (`show`; lanterns, song)
- Cue cards she reads one at a time: "Tap the fan.", "Bang the drum!", "Flash the pink lamp!"
- Step: `explore` finds with `fx`: the prop performs (spins, shakes, glows; a lit lamp stays lit).
- A stage curtain can be a `lock` with `lock: "curtain"` (a password sign: "Let's ___ a song!").
- The big finish is a `follow-directions` (two cues in order).
- Feels like putting on a show: every right read makes something happen on stage.

**Treasure hunt / chase** (`hunt`; the map, kites)
- A clue to read ("It is in the pan.", "It ran up the slope."), then 2–3 ways drawn as pictures only.
- Step: `go`, 1–3 legs; the right way may lead into another room (`to`), so she walks the hunt room by room.
- `chase: true`: the Muddler peeks out of the right way and runs on to the next leg.
- An `explore` at the end finds the treasure (the gold pin, the kite in the hole).
- Feels like following a trail: the background changes with every right way.

**Escape room** (`escape`; bun hut, dress shop)
- The original kit: a spelling `lock` on the door, an `explore` room, `use-item`, `code` chest, password door.
- Notes to read hide the things; the bag holds what she found; the code note opens the chest.
- Hotspots are painted props; the door and gate leaves are painted (`prop-door`, `prop-gate`).
- One spelling game (scramble/silly) sits between room steps where it fits.
- Feels like getting in and fixing a room the Muddler messed up.

**Detective** (`detective`; pet den, lost drum)
- She collects clues in a room (`explore`: muddy prints on the bed, wet prints on the log).
- Step: `suspect`, a clue note with 2–3 short clues ("It is big. It is in the mud.") and 2–4 suspects as pictures.
- Only one suspect fits every clue; a wrong one says which clue it does not fit (`oops`).
- Always a silly mix-up, never a baddie (`explain`: the pig wanted a sun hat for its mud bath).
- The solved case gives back the missing thing, which a `use-item` returns.

**Errand** (`errand`; gift stand, picnic)
- Find things in one place (`explore`: "The plum is in the red gift."), maybe walk somewhere (`go`).
- Deliver each one by reading who wants it (`use-item`: "The crab wants a plum.").
- Wrong deliveries are funny refusals ("The frog does not want a plum. Ribbit!").
- Each delivery is its own decision; the bag empties as she goes.
- Feels like helping: every pal gets the right gift.

**Recipe** (`recipe`; cake, the Muddler's gift)
- A recipe card hangs over the kitchen with 1–4 lines; the line to read now is lit.
- Step: `recipe`; she taps the thing the line names and it hops into the bowl (`bowl` hotspot).
- A wrong thing bounces off with its own line (`oops` per line, or the hotspot's own).
- A `magic-word` bakes it; the last line `gives` what she made, which she then hands over.
- Feels like cooking together: done lines turn gold.

## Step types

| Type | She reads | She does | World change |
|---|---|---|---|
| `lock` (spell) | a sign with one gap (`the ___ hut`) | puts letter tiles in order | door/gate/curtain opens, shows what's behind |
| `lock` (password) | a sign with one gap + 2–3 word cards | taps the word that fits | door/gate/curtain opens |
| `explore` | 1–4 short notes or cue cards, one at a time | taps the place in the room | a thing goes into her bag, and/or the prop performs (`fx`) |
| `use-item` | "Pop the hat on the cat." | drags (or tap-taps) a bag thing onto a place | the thing sits there |
| `follow-directions` | 2–3 instructions | taps them in order | may give a thing |
| `code` | a code note ("a cup, a pan, a bun") | taps pictures in that order on the chest dials | chest opens, gives a thing |
| `go` | 1–3 hunt clues, one per leg | taps the way (a picture) | she walks into the room the way leads to (`to`) |
| `suspect` | 1–3 short clues in one note | taps the one suspect that fits them all | the missing thing comes back (`gives`) |
| `recipe` | 1–4 recipe lines, one at a time | taps the thing each line names | it goes into the bowl; the last line gives what she made |

`explore`, `recipe` and `go` are made of parts (finds, lines, legs): one reading decision per part, each with its
own hint ladder and its own learner record. Bag, found places, placed and used things, solved cases, lasting
effects and the room she is in are never stored: `worldAt(quest, step, part)` in `src/engine/quest.js` rebuilds
them from the content and the run position, so a reload mid-room comes back exactly where she was. A level-up
earned on any decision is celebrated as she moves on (`src/components/LevelUp.jsx`, shared with Play).

## Art

Painted props: `public/art/prop-*.webp` (63 sprites, 320 px, cut from seven generated sheets by
`art/pipeline/quest_sprites.py`; raw sheets in `art/batch5/sprites/`). Rooms reuse the room and scene pictures
(`room-bakery`, `room-bedroom`, `room-magic-school`, `scene-*`). Hotspots stay in the safe band (wall/shelf y 35–58,
floor y 72–82, x 26–70) so the companion, the avatar, the note and the bag never cover them.
