# Word game data (content/play)

`npm run content` turns these hand-checkable sources into `src/gen/play.json` (shape: PLAN.md "T5.4 INTERFACES").
The build fails, printing the offending entries, when a rule breaks. `src/engine/play-data.test.js` re-checks every
rule on the written file and shows each rule failing on deliberately broken data.

| Source | What it holds |
|---|---|
| `nouns.txt` | regular nouns; the plural is generated (`box` gives `boxes`, `city` gives `cities`) |
| `verbs.txt` | regular verbs; `-s`, `-ed`, `-ing` are generated (`hop` gives `hopped`, `hopping`) |
| `adjs.txt` | adjectives that take `-er` / `-est` |
| `plain.txt` | words taken exactly as written: little words, numbers, colours, irregular verbs and forms, mass nouns |
| `blocklist.json` | whole words kept out of the merge (mild, short); it only matters for words the content or an inflection would bring in |
| `sweep-nouns.txt`, `sweep-verbs.txt`, `sweep-plain.txt` | ordinary words found by reading the system dictionary (every 2-6 letter word that stages 0-4 read, every 2-5 letter word above); those the tagger reads at stage 4 or lower join the word list, the rest go to `extra` |
| `extra.txt` | real, harmless words a grown-up knows but a 2nd-grader may not (keg, rut, thyme ...): `extra` in play.json |
| `pictures.json` | Guess My Word: the word, its picture, 4 clue pictures |
| `rhymes.json` | families by American sound; `sound` is the same string for families that sound alike (`air`, `ear`, `ie` ...) |
| `parts.json` | silly sentence parts: `who`, `did` (with an `effect`), `where` |

In every `.txt` file a `#` line is a comment and a line holding only `--` splits the list: above it are very common
words (gardens prefer them), below it less common ones. Every word of the reading content that fits 2-8 letters is added
too (unless it is on the blocklist).

## Rules worth knowing

- **`extra`** (play.json): a sorted list of spellings only. The games accept them when a girl builds them; nothing else
  plays or hints them and none is in `words`. Words that fit the sweep but read at stage 5 or higher, and the inflected forms
  of uncommon tier-2 words that read at stage 8 or higher (to keep `words` under 5,000), live here too.

- **Stage** comes from `scripts/tagger.mjs`. One refinement: a form made from another word in the list (plural, `-ed`, `-ing`, `-er`, `-est`, `-ly`, `-ful`, `-y`)
  is never earlier than that word (`flying` is not easier than `fly`). `baseCandidates` finds the base; `FALSE_PAIRS` lists the few
  words that only look like word + ending (`story`, `army`).
- **Overrides**: words that decode easier than they sound live in `content/word-overrides.json` (each with a comment). Only
  words that are not in the reading content may be added there; an override on a content word changes `content.json`.
- **Tiles** (`t`): one tile per grapheme; a split vowel is two letter tiles (`cake` is `c-a-k-e`); an `-s` / `-ed` suffix is cut
  into letters. Heart words and override words may have tiles taught after their own stage (`the`, `said`).
- **Emoji**: Emoji 13 or older only (older tablets lack the newer pictures); one code point plus optional variation selector, no joined sequences.
  `scripts/play-lib.mjs` holds the list of newer ranges it rejects.
- **Gardens**: fixed seed 20261216, so the file is the same every build. Stage 0 has only eight letters, so its gardens are the
  eight ways of leaving one letter out. From stage 3 up the sets are seeded from words that use what the stage teaches.
- **Size**: the id lists a stage-11 girl can read (rhymes, gardens, parts) must each stay under 900 bytes of JSON; parts is
  the tight one (2-character ids), so keep the parts lists short.

## Honest shortfall

Stage 0 has only 8 letters (`a m s t p f i n`), so only a few words can be named from one picture: `man`, `map`, `pin`,
`pan`. Stage 0 also has a single past-tense verb (`sat`). Those minimums are written into `MIN` in `scripts/play-lib.mjs`.
