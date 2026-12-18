# Live play: backend, rules and client (PLAN T5.1)

The twins play together from their own tablets: each can visit the other's home and both avatars move live. They
can also send preset messages and gifts. Firebase does the work (Spark, the free plan): Anonymous Auth plus the
Realtime Database in europe-west1. There are no Cloud Functions, so everything here is enforced by the database
rules and by the client.

| File | What it is |
|---|---|
| `src/lib/live.js` | The client. It is the only module that imports Firebase, and Vite splits it into its own lazy chunk. |
| `src/lib/live-local.js` | The small part in the main bundle: joined or not, the progress outbox, `loadLive()`, `startLiveSync()`. |
| `src/lib/live-code.js` | Family and parent codes, family id and parent key derivation. Pure code. |
| `src/lib/live-schema.js` | Builds the rules from the app's own lists. |
| `src/lib/live-match.js` | A word game on two tablets: joins one round of `src/play/match.js` to the wire (T5.4d). No Firebase in it. |
| `src/lib/live-ids.json` | The chat allow-lists: `phrases`, `stickers`, plus `pets`. Read by both the app and the rules. |
| `database.rules.json` | **Generated** by `npm run rules`. `npm test` fails if it is stale (`live-rules.test.js`). |
| `components/parent/FamilyPanel.jsx` | The "Family play" panel in the grown-ups area, behind the parent PIN. |
| `tests/rules/*.test.js` | Emulator tests (`npm run test:rules`). They need Java; plain `npm test` does not. |
| `dev/live.html` | Dev harness for the two-window test (`npm run emulators` + `npm run dev:live`). |

## Identity

- **A device is a uid.** On first use, each tablet or browser profile signs in anonymously once. The uid is kept in
  that origin's IndexedDB. Clearing site data makes the device a new one, and a grown-up then joins it again.
- **Sign in first, then connect.** `createLive` keeps the database offline until the device has its uid (a kept one, or
  the first anonymous sign-in in `uid()`). The SDK reads the auth token as it opens a connection, and a read begun
  during the first sign-in can come back "no user" after the sign-in's own token update and overwrite it. That
  connection then never sends its credential, and the join's write is refused as a wrong code (on the emulator, 7 to
  16 of 40 back-to-back joins; `@firebase/database` 1.1.7 and 1.1.8). A device with no uid can do nothing anyway.
- **A girl is a kid id**, `k` + 16 base32 characters (80 random bits). It is family-wide, so the same girl can play on
  two tablets. Each device keeps its own map `ws:live.kids = {localProfileId: kidId}`.
- **Device roles:**
  - `kid`: holds girls and writes their things.
  - `parent`: reads progress and holds no girls.
  - The rules forbid a device from being both. A parent device can never write a girl's presence or progress, and a
    girl's tablet can never read anyone's progress.

## The codes

| | Family code | Parent code |
|---|---|---|
| Format | 12 Crockford base32 symbols, shown `XXXX-XXXX-XXXX` | same |
| Entropy | 32^12 = **2^60** | 2^60 |
| Grants | join the family as a girl's tablet | together with the family code: join as a parent device |
| Stored | on each joined device, in `ws:live.code`. It is shown again only in the grown-ups area, behind the PIN. | nowhere: shown once when it is made |
| In the database | never. The family's key is `fid = "f" + sha256("word-sparkle:family:v1:" + code)[0..32]` | never. Only `sha256("word-sparkle:parent:v1:" + fid + ":" + code)` is stored, as a key under `pkeys/`, and nobody can read `pkeys/` |

- **Typing:** case, spaces and dashes are ignored, O reads as 0, and I or L read as 1. The input is an ordinary text
  field with autocorrect and spellcheck off.
- **Guessing:** each guess is one database write. At 1,000 guesses a second, an attacker needs about 18 million years
  on average to hit one family (2^59 tries). Nobody can list `/families`.
- **Never in the repo:** neither code. Tests generate codes, and the examples in comments are patterns
  (`ABCD-EFGH-JKMN`).

## Joining and roles

1. **Create.** In the grown-ups area: Family play → "Create a new family" → "A girl's tablet" or "A grown-up's phone
   or computer". One write, `update(/families/{fid}, {meta, pkeys/{pk}: true, devices/{uid}})`. The rules allow
   `meta` only when it does not exist yet, when `meta.by` is the writer, and when the same write registers the
   writer's device and at least one parent key. Both codes are shown once, with "write them down".
2. **Join a girl's tablet.** Type the family code. The client writes `devices/{uid} = {role:'kid', t}`. The rules
   allow that write only into a family whose `meta` exists. A wrong code therefore hits an empty fid: the write is
   refused, nothing is created, and nothing about any family is revealed (the client shows "No family has that
   code").
3. **Join a grown-up's device.** Tick "This is a grown-up's device" and type both codes. The client then writes
   `{role:'parent', pk}`. The rules check that `pkeys/{pk}` exists and that the device holds no girls.
4. **New parent codes.** A parent device can mint a new parent code ("New parent code"). Old codes keep working.
5. **Link the girls.** On a joined tablet, each local player shows either "Add {name} to family play" (a new kid id)
   or "She is {nick} from another tablet" (link to that girl's existing kid id).
6. **Leave.** "Leave the family" removes the device entry and the local state. The play data stays on the tablet.

**Who to make the parent device:** a grown-up's phone or laptop that opens the game URL. If the family has only the
two tablets, create the family as "A girl's tablet". Nobody then reads progress from the server, and the grown-ups
area keeps showing each tablet's own local numbers (T6.1).

## Data layout (`/families/{fid}/…`)

| Path | Value | Read | Write |
|---|---|---|---|
| `meta` | `{v:1, by:uid, t}` | members | once, at creation |
| `pkeys/{pk}` | `true` | **nobody** | the creator at creation; parent devices later |
| `devices/{uid}` | `{role, kids:{kidId:true}?, pk?, t}` | that device and parent devices | that device only, and only if `meta` exists |
| `kids/{kidId}` | `{nick, recipe, owned?:{itemId:true}, t}` | members | a device registered for her (claim and create in one write). `owned` = her shop pieces, so her sister's gift list leaves them out (T5.2) |
| `homes/{kidId}` | `{v, bg, items:{0..99: {id, x, y, flip, uid?, z?}}, t}` | members | a device registered for her |
| `presence/{roomKidId}/{kidId}` | `{x, y, expr, recipe, seat?, hop?, t}` | members | a device registered for `kidId`, in a home that exists: her own room, or her sister's while `knocks/{roomKidId}/{kidId}/ans` is `'in'` (the pass). Removing it: her own device, or the room's owner (seeing a guest out), or a parent |
| `knocks/{hostKid}/{guestKid}` | `{t, ans?: 'in'\|'no'}` | the host's and the guest's devices | create `{t}` only: the guest's device (≠ host, host exists, no knock there yet). `ans`: only the host's device, on a knock that exists. Delete: either girl's device or a parent. Never edited otherwise (T5.2) |
| `matches/{hostKid}/{guestKid}` | `{game, t, ans?: 'in'\|'no', moves?: {n: move}}` | the host's and the guest's devices | create `{game, t}` only: the host's device (≠ guest, guest exists, no match there yet). `ans`: only the guest's device, once. `moves/{n}`: appended only, after `'in'`, `n` = 0 or `n-1` exists, `move.n` = `n`, `move.seat` 0 from the host's device and 1 from the guest's, 200 at most, never edited. Delete: either girl's device or a parent (T5.4d) |
| `gifts/{toKid}/{pushId}` | `{from, itemId, ts}` | devices registered for `toKid` | create: a device registered for `from` (≠ `toKid`). Delete: the recipient or a parent. Never edited. |
| `msgs/{toKid}/{pushId}` | `{from, phraseId?, stickerId?, ts}` | devices registered for `toKid` | same as gifts |
| `progress/{kidId}/{date}/{uid}` | the day's record (`engine/history.js` `toSyncPayload`) | **parent devices only** | that device (`uid`), for a girl it is registered for |

- **No read is granted at `/`, `/families` or `/families/{fid}`.** In this database a read grants everything below
  it, so a family-level read would leak `progress`. A test asserts this (`live-rules.test.js`).
- **Validation on every field.**
  - Types and ranges: coordinates 0..10000 room units, minutes ≤ 1440, accuracies 0..1, integers where counts are
    expected.
  - Allow-lists: avatar parts, worn pieces (recipe.js `WEAR_SLOTS` that have art) and expressions (avatar manifest), pets, furniture and backdrops (`room.js`), giftable
    items (`shop-data.json`), and `phraseId`/`stickerId` (`live-ids.json`).
    A new piece or slot needs its rules deployed before the app: under older rules the whole write is refused.
  - Regexes:
    - nickname: `^[A-Za-z][A-Za-z0-9 .'-]{0,11}$`
    - `hardest` item ids: `^[a-z0-9][a-z0-9-]{0,47}$`, five at most
    - dates: `YYYY-MM-DD`, matching the key
    - kid, push and family ids
  - `$other: false` at every object, so no extra field gets through. **No free text exists anywhere.** The nickname
    is the one typed value PLAN §4.10 allows, and it is tightly bounded. The `hardest` item ids are id-shaped and
    only a parent device can read them.
- **Timestamps** (`t`, `ts`) must be within +1 min and −5 min of the server's `now`. The client always writes
  `serverTimestamp()`, so a healthy write equals `now`. A forged or stale time is refused, for example a presence
  `t` an hour ahead.
- **Homes are opaque to live play.** `room.js` owns the layout, its units and its versions (the 3× wider room). The
  rules only bound the shape, with generous constants (`COORD_MAX` 10000, `HOME_MAX_ITEMS` 100) instead of
  `ROOM_W`/`MAX_ITEMS`. `homes.subscribe` returns `{v, bg, items}` raw, and the UI passes it through
  `normalizeRoom`.

## Presence

- `presence.enter(roomKidId, {kidId, x, y, expr, recipe})`:
  1. Arms `onDisconnect(ref).remove()`.
  2. Writes the full entry.
  3. Starts a 20 s heartbeat that writes only `t`.
- `move()` sends at most one write per 50 ms, and the last position always goes out. The look (`recipe`) goes along
  only when it changed.
- When a tablet closes or its line drops, the server runs the `onDisconnect` and the sister sees the avatar vanish.
  When the line comes back, the client re-arms and re-writes the entry.
- `subscribe()` hides entries whose `t` is older than 60 s, for a crash where the server has not noticed yet.
- **Same girl on two devices in the same room:** both write the same node. Her avatar appears where the device that
  wrote last put her. If one of the two devices leaves, its `onDisconnect` removes the node, and the other device's
  next move or heartbeat (≤ 20 s) puts it back. Nothing breaks, and no data belongs to the other device.

## Visits (T5.2)

- **Online** is the sister's own presence entry `presence/{sister}/{sister}`: she is "home" while her room or her
  phone is on screen. No other online signal exists. Parent devices hold no girl, so they are never visitable.
- **Knock first.** The guest writes `knocks/{host}/{guest} = {t}` (with an `onDisconnect` remove). The host's
  doorbell rings for a fresh unanswered knock (≤ 60 s old). "Come in" writes `ans:'in'`, "Not now" `ans:'no'`. No
  answer: the guest's tablet gives up after 40 s, never showing a clock, and removes the knock.
- **The pass.** `ans:'in'` is what the rules check before the guest may write her presence into the host's room. It
  lasts the whole visit. Ending the visit (either girl, or either tablet going away: both arm `onDisconnect`
  removes) deletes the knock, and the host's device also removes the guest's presence. A guest can't re-enter
  without knocking again.
- **Ending in one go.** `presence.leave`, `knocks.end` and `matches.end` send their removes and then the `onDisconnect`
  cancels in the same moment, with no round trip between, and await only the removes. If the line goes mid-way, the
  server has applied only the start of the batch, and with the removes first every start ends with the nodes gone (a
  cancel that did not arrive leaves its handler, which removes the node). Cancels first lost the remove in 8 of 12
  tries on the emulator (a knock left behind keeps her pass). A cancel cut off by a drop is never answered (the SDK
  forgets the requests in flight), so awaiting it would hang.
- **Look, don't touch.** The guest reads `homes/{host}` and draws it. She can walk, hop, sit on a free seat and tap
  things; her seat lives only in her own presence. She has no write access to the host's home at all.
- **Client:** `src/lib/family.js` (main bundle; loads this chunk only on a joined device) keeps one session per girl
  across the room and the phone, so opening the phone never ends a visit; leaving both (a quest, the map) or putting
  the tablet away ends it after 3 s.

## Word games together (T5.4d)

- **The match.** The girl who asks is the host and seat 0. Her ask is `matches/{host}/{guest} = {game, t}`; her sister's
  `ans` starts the round; then both tablets append their moves and each runs the same engine (`src/play/match.js`) on
  the same log. Nothing about a round is stored: both sides arm an `onDisconnect` remove, the last move or either girl
  leaving removes it, and an ask older than 60 s is never shown and is overwritten by the next one.
- **What is never sent:** a stage, a wrong try, a hint, a score, a time. A tile list made for her stage is in her own
  moves (`deal`, `draw`), as the solo engine does it. The rules hold every field of every move to a table
  (`MATCH_MOVES` in `live-schema.js`): whole numbers in a range, tiles of 1-4 small letters, id-shaped ids. A new
  game, move or field goes into that table, then `npm run rules` and a rules deploy.
- **Who can be asked:** a sister who is home (her own presence entry) and whose tablet's server knows `matches`
  (`canPlay`: the read was not refused). In a round she is not home (`useFamily(id, 'round')`), so nobody asks or
  knocks; the Games menu, the partner step and the party are home again. An ask that comes in during a round waits for
  the party, if it is still on.
- **Both ask at once:** the ask of the girl whose kid id sorts first stands; the other tablet withdraws its own and
  answers `'in'`.
- **Order:** seat 1 deals only after seat 0's deal has arrived. Moves wait in an inbox until the screen has finished
  showing the last one.
- **Gone:** the match node disappears (a closed tablet, the back button, a dropped line: both sides' `onDisconnect`),
  or a move is refused. A match that is gone never comes back; on each tablet the Unicorn takes the other seat and the
  round goes on from the same log.
- **With a visit:** a round never ends one. A girl with a guest in her room stays home while she plays, until the guest
  leaves. A girl who is a guest herself is not home, so she cannot be asked. Letting a sister in takes back an ask of
  her own. Leaving the room, the phone and the games for 3 s, or putting the tablet away, ends an ask and a match just
  as it ends a visit.

## Messages, gifts, 60-day retention

- `sendMsg` and `sendGift` check the allow-lists before writing, and the rules check them again.
- `inbox(kidId, cb)` delivers `{msgs, gifts}`, oldest first.
- **Retention:** the free plan has no scheduled server jobs, so the recipient's device deletes its own messages older
  than 60 days. It does this on the first inbox snapshot and on every sync pass (`pruneMsgs`: a query
  `orderByChild('ts').endAt(now − 60 days)` on the indexed `ts`, then one multi-path delete). The rules let only the
  recipient's devices or a parent delete. The sender can neither read nor delete the sister's inbox.
- **Limitation:** an inbox on a tablet that never opens again keeps its old messages until a parent deletes them.
- **Gifts are claimed** by `claimGift`: the app grants the item locally first, then deletes the gift. If the same
  girl plays on two tablets, the gift lands on whichever opens it first.
- **Paying for a gift (T5.2):** the sender's device writes the gift first and takes her sparkles only after the
  server confirmed it (no charge when offline or refused), and remembers the piece so it can't be sent twice. The
  receiver's device remembers opened gift ids, so a gift that comes back (the delete had not reached the server) is
  cleared, never granted twice. A piece she already owns turns into another of the same kind at that price or less.

## Progress: local first, server copy, offline

- The day record stays in `engine/history.js` on the tablet, unchanged.
- `progress.push(kidId, date, record)` writes the cleaned record to the local outbox (`ws:live-outbox`, survives a
  reload) and then flushes it.
- `flush()` sends each entry, and an entry leaves the outbox only after the server confirms it. A newer record for
  the same day replaces the queued one, and a late confirmation of the old one does not drop the new one.
- Nothing is sent while offline. The flush runs again on every reconnect (`.info/connected`), on the window `online`
  event, every 5 minutes, and when the tablet is put away (`visibilitychange`). `startLiveSync()` queues the last 7
  days of every linked girl on each pass.
- **Same girl on two tablets:** each device writes its own copy, `progress/{kid}/{date}/{uid}`, so neither tablet
  overwrites the other's day. `progress.readAll` merges the copies for the parent:
  - minutes, items, first-try and hints are added up;
  - stage and words mastered take the maximum;
  - accuracies are averaged, weighted by items.

## Bundle and offline

- The Firebase SDK (`firebase/app`, `firebase/auth`, `firebase/database` only) is in the `live-*.js` chunk:
  257.9 KB, 77.6 KB gzip.
- `live-local.js` loads that chunk only when this device has joined a family, after a 3 s delay, or when a grown-up
  taps join or create.
- With no family, no network or a refusing server, the game is untouched. Every live call is awaited by its caller,
  and `startLiveSync` swallows failures.
- The service worker precaches the chunk with the rest of the app, so a joined tablet loads it offline too.

## Running it

```
npm test                 # unit tests, incl. "database.rules.json is up to date"; no Java needed (CI)
npm run rules            # regenerate database.rules.json after changing any list
npm run test:rules       # emulator: rules tests + live.js client tests (needs JDK 21: JAVA_HOME defaults to Homebrew openjdk@21)
npm run emulators        # auth + database emulators for manual testing (project demo-word-sparkle, ports 9099/9000)
npm run dev:live         # the app and /dev/live.html against the emulators
```

**Mutation check:** `RULES_FILE=<file> npm run test:rules` runs the same tests against another rules file. Six rules
were each weakened one at a time, and the tests caught every one:
- progress readable by members
- any string as `phraseId`
- join without a family
- presence with any time
- inbox readable by members
- extra message fields

The same for `matches` (T5.4d), eleven, each caught by `tests/rules/matches.test.js`: any member writing in any seat, a
skipped number, an edited move, a move before `'in'`, an extra field in a move, a number that is not its key, a list of
any length, free text as a tile, anyone reading, an ask that answers itself, a second answer.

## Deploying the rules (owner only)

The rules live only in this repo until the owner deploys them. **The real project is still in locked mode, so live
play does nothing in production until then.**

1. `npx firebase login` (interactive, LiaD's Google account; once per machine).
2. From `app/`, run `npx firebase deploy --only database`. `.firebaserc` names `word-sparkle-c7e6b`.
3. Alternative to steps 1–2: paste `database.rules.json` into Console → Realtime Database → Rules → Publish.

After any change to the allow-lists, run `npm run rules` and deploy the rules **before** shipping the app that sends
the new ids.

**`matches` (T5.4d) can go out in either order.** The app before it never touches `matches`. The app with it, on rules
without it, finds the read refused and shows no sister to play with; an ask that is refused ends as "Maybe later!".

## Free plan (Spark) headroom

Official limits (firebase.google.com/pricing, checked 2026-12-14) against our expected use with 2–4 devices:

| Realtime Database | Spark limit | Our use |
|---|---|---|
| Simultaneous connections | 100 | ≤ 4 (one per open tablet/browser) |
| Stored | 1 GB | < 1 MB/year: girls ~0.3 KB each, homes ~2 KB each, progress ~0.25 KB per girl-device-day (≈ 0.2 MB/year for two girls), messages capped by the 60-day clean-up |
| Downloaded | 10 GB/month | worst case ~0.3 GB/month: both girls walking non-stop for their whole 30 min/day at 20 position writes/s × ~150 B each, received by the other device, plus heartbeats and connection overhead; normal tap-to-walk play is far less |

Anonymous Auth on Spark has no cost at this scale (a handful of uids). Auto clean-up of anonymous users stays OFF:
deleting a device's uid would orphan its `devices/{uid}` entry and force a re-join.
