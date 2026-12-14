// The Realtime Database rules for live play, built from the same lists the app uses (PLAN T5.1, app/docs/live.md).
// app/database.rules.json is GENERATED from buildRules(): run `npm run rules` after changing any list below (avatar
// parts, furniture, rooms, shop items, pets, live-ids.json phrases/stickers, stage count). `npm test` fails when the
// file on disk is out of date (live-rules.test.js), so a list change can never ship with stale rules.
//
// Shape of the data, all under /families/{fid} (fid = familyIdFor(code), lib/live-code.js):
//   meta                      {v:1, by:uid, t}                  written once, when the family is created
//   pkeys/{parentKey}         true                              nobody can read it; proves the parent code
//   devices/{uid}             {role:'kid'|'parent', kids:{kidId:true}, pk?, t}
//   kids/{kidId}              {nick, recipe, owned?, t}         written by a device registered for that kid; owned =
//                             {shopItemId: true}, the pieces she has, so her sister's gift list leaves them out (T5.2)
//   homes/{kidId}             {v, bg, items:{0..HOME_MAX_ITEMS-1: {id, x, y, flip, uid?, z?}}, seat?, t}   (opaque to live play:
//                             lib/room.js owns the layout and its versions; the rules only bound its shape)
//   presence/{roomKidId}/{kidId}  {x, y, expr, recipe, seat?, hop?, t}  removed by onDisconnect; seat = the uid of the
//                             piece she sits or lies on in that room (lib/room.js seats), absent when she stands; hop =
//                             a counter, each new value is one hop. In her own room any time; in her sister's only
//                             while the sister's "come in" pass exists (knocks below). The room's girl may remove a guest.
//   knocks/{hostKid}/{guestKid}   {t, ans?}  the guest knocks (creates it, no ans); the host answers ans 'in' (the pass
//                             for the whole visit) or 'no'; either girl removes it. Both sides arm onDisconnect removes.
//   gifts/{toKid}/{pushId}    {from, itemId, ts}
//   msgs/{toKid}/{pushId}     {from, phraseId?, stickerId?, ts} (at least one of the two)
//   progress/{kidId}/{date}/{uid}  the daily record (engine/history.js), one copy per device; parent devices only read
import ids from './live-ids.json';
import stagesJson from '../../content/stages.json';
import * as recipeModule from '../avatar/recipe.js';

const { PARTS_V2 } = recipeModule;
/** The optional worn pieces of a recipe (hat, glasses, ...), when recipe.js has them; each is its own allow-list. */
export const WEAR_SLOTS = Object.freeze([...(recipeModule.WEAR_SLOTS || [])].filter((s) => (PARTS_V2[s] || []).length));
// Read-only use of room.js: its id lists. Its layout units and item cap are its own (rooms may grow), so the bounds
// below are generous constants, not ROOM_W/MAX_ITEMS.
import { FURNITURE, EXTRA_FURNITURE, ROOMS } from './room.js';
import { SHOP_ITEMS } from './shop.js';
import { NAME_MAX } from './profiles.js';

export const PHRASE_IDS = Object.freeze([...ids.phrases]);
export const STICKER_IDS = Object.freeze([...ids.stickers]);
export const MSG_RETENTION_MS = 60 * 24 * 60 * 60 * 1000; // 60 days
// A timestamp is accepted when it is at most 1 min ahead of and 5 min behind the server clock. The client writes
// serverTimestamp(), so a healthy write is always exactly `now`; the window only absorbs a slow connection.
export const TS_AHEAD_MS = 60 * 1000;
export const TS_BEHIND_MS = 5 * 60 * 1000;
// Nicknames: letters, digits, space, dot, apostrophe, dash; starts with a letter; NAME_MAX characters at most.
export const NICK_RE = new RegExp(`^[A-Za-z][A-Za-z0-9 .'-]{0,${NAME_MAX - 1}}$`);
// Item ids in a day's `hardest` list: id-shaped (lower-case letters, digits, dashes), never words with spaces.
export const ITEM_ID_RE = /^[a-z0-9][a-z0-9-]{0,47}$/;
export const STAGE_MAX = stagesJson.stages.length - 1;
// Room-unit bounds for homes and presence: generous enough for any room size lib/room.js may use (3x wide and more).
export const COORD_MAX = 10000;
export const HOME_MAX_ITEMS = 100;

/** The allow-lists the rules enforce (exported so the tests and the client check against the same thing). */
export function allowLists() {
  const uniq = (a) => [...new Set(a)];
  return {
    skins: uniq(PARTS_V2.skins),
    hairs: uniq(PARTS_V2.hairs),
    hairColors: uniq(PARTS_V2.hairColors),
    outfits: uniq(PARTS_V2.outfits),
    faces: uniq(PARTS_V2.faces),
    ...Object.fromEntries(WEAR_SLOTS.map((s) => [s, uniq(PARTS_V2[s])])),
    pets: uniq(ids.pets),
    furniture: uniq([...FURNITURE, ...EXTRA_FURNITURE].map((f) => f.id)),
    rooms: uniq(ROOMS.map((r) => r.id)),
    giftItems: uniq(SHOP_ITEMS.map((it) => it.id)),
    phrases: uniq(PHRASE_IDS),
    stickers: uniq(STICKER_IDS),
  };
}

// ---- rule expression helpers ---------------------------------------------------------------------------------------
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const oneOf = (list) => {
  if (!list.length) throw new Error('live-schema: an allow-list is empty');
  for (const v of list) if (!/^[a-z0-9-]+$/.test(v)) throw new Error(`live-schema: id "${v}" is not id-shaped`);
  return `newData.isString() && newData.val().matches(/^(${list.map(esc).join('|')})$/)`;
};
const re = (r) => `newData.isString() && newData.val().matches(${r.toString()})`;
const num = (lo, hi) => `newData.isNumber() && newData.val() >= ${lo} && newData.val() <= ${hi}`;
const int = (lo, hi) => `${num(lo, hi)} && newData.val() % 1 === 0`;
const TS = `newData.isNumber() && newData.val() <= now + ${TS_AHEAD_MS} && newData.val() >= now - ${TS_BEHIND_MS}`;
const NO_OTHER = { $other: { '.validate': false } };

const FAM = "root.child('families').child($fid)";
const MEMBER = `(auth != null && ${FAM}.child('devices').child(auth.uid).exists())`;
const PARENT = `(auth != null && ${FAM}.child('devices').child(auth.uid).child('role').val() === 'parent')`;
/** This device is registered for kid `k` (an expression giving a string), before the write. */
const OWNS = (k) => `(auth != null && ${FAM}.child('devices').child(auth.uid).child('kids').child(${k}).exists())`;
const KID_ID_RE = /^k[0-9a-hjkmnp-tv-z]{16}$/;
const PUSH_ID_RE = /^[-0-9A-Za-z_]{20}$/;
const ITEM_UID_RE = /^i[0-9]{1,4}$/; // a placed piece's uid (lib/room.js nextUid); also what a seat names
const FID_RE = /^f[0-9a-f]{32}$/;
const PK_RE = /^[0-9a-f]{64}$/;
const DATE_RE = /^20[2-9][0-9]-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/;
const fromIsMine = `newData.child('from').isString() && newData.child('from').val().matches(${KID_ID_RE}) && ${OWNS("newData.child('from').val()")}`;
const kidExists = (k) => `${FAM}.child('kids').child(${k}).exists()`;
/** The host let this guest in: her answer on the guest's knock is 'in' (before the write). */
const LET_IN = (host, guest) => `${FAM}.child('knocks').child(${host}).child(${guest}).child('ans').val() === 'in'`;
/** A key (not a value) on an allow-list. */
const keyOneOf = (key, list) => {
  oneOf(list); // same id checks
  return `${key}.matches(/^(${list.map(esc).join('|')})$/)`;
};

function recipeRule(L) {
  return {
    '.validate': "newData.hasChildren(['v', 'skin', 'hair', 'hairColor', 'outfit', 'face'])",
    v: { '.validate': 'newData.val() === 2' },
    skin: { '.validate': oneOf(L.skins) },
    hair: { '.validate': oneOf(L.hairs) },
    hairColor: { '.validate': oneOf(L.hairColors) },
    outfit: { '.validate': oneOf(L.outfits) },
    face: { '.validate': oneOf(L.faces) },
    ...Object.fromEntries(WEAR_SLOTS.map((s) => [s, { '.validate': oneOf(L[s]) }])),
    pet: { '.validate': oneOf(L.pets) },
    ...NO_OTHER,
  };
}

/** A gift or message inbox: the sender's device creates, only the recipient's device (or a parent) reads and deletes. */
function inboxRule(fields, extraValidate) {
  return {
    $toKid: {
      '.read': OWNS('$toKid'),
      '.indexOn': ['ts'],
      $id: {
        '.write': [
          `(!data.exists() && newData.exists() && $id.matches(${PUSH_ID_RE}) && ${fromIsMine} && newData.child('from').val() !== $toKid && ${kidExists('$toKid')})`,
          `(data.exists() && !newData.exists() && (${OWNS('$toKid')} || ${PARENT}))`,
        ].join(' || '),
        '.validate': `newData.hasChildren(['from', 'ts'])${extraValidate ? ' && ' + extraValidate : ''}`,
        from: { '.validate': re(KID_ID_RE) },
        ts: { '.validate': TS },
        ...fields,
        ...NO_OTHER,
      },
    },
  };
}

export function buildRules(L = allowLists()) {
  const recipe = recipeRule(L);
  return {
    rules: {
      '.read': false,
      '.write': false,
      families: {
        // No .read here or at $fid: nobody can list families, and no member reads a whole family (that would cascade
        // into progress). Each subtree below grants exactly what it needs.
        $fid: {
          meta: {
            '.read': MEMBER,
            // Created once, by a device registering itself and at least one parent key in the same write.
            '.write': `auth != null && $fid.matches(${FID_RE}) && !data.exists() && newData.exists() && newData.parent().child('devices').child(auth.uid).exists() && newData.parent().child('pkeys').exists()`,
            '.validate': "newData.hasChildren(['v', 'by', 't'])",
            v: { '.validate': 'newData.val() === 1' },
            by: { '.validate': 'newData.val() === auth.uid' },
            t: { '.validate': TS },
            ...NO_OTHER,
          },
          pkeys: {
            $pk: {
              // Never readable. Added when the family is created (by its creator), or later by a parent device.
              '.write': `auth != null && !data.exists() && newData.exists() && $pk.matches(${PK_RE}) && ((!${FAM}.child('meta').exists() && newData.parent().parent().child('meta').child('by').val() === auth.uid) || ${PARENT})`,
              '.validate': 'newData.val() === true',
            },
          },
          devices: {
            $uid: {
              '.read': `auth != null && (auth.uid === $uid || ${PARENT})`,
              // A device writes only its own entry, and only into a family that exists (a wrong code creates nothing:
              // its fid has no meta). It may leave (delete) at any time.
              '.write': `auth != null && auth.uid === $uid && $fid.matches(${FID_RE}) && newData.parent().parent().child('meta').exists()`,
              '.validate': [
                "newData.hasChildren(['role', 't'])",
                "((newData.child('role').val() === 'kid' && !newData.hasChild('pk')) || (newData.child('role').val() === 'parent' && newData.hasChild('pk') && !newData.hasChild('kids')))",
              ].join(' && '),
              role: { '.validate': "newData.val() === 'kid' || newData.val() === 'parent'" },
              pk: { '.validate': `${re(PK_RE)} && newData.parent().parent().parent().child('pkeys').child(newData.val()).exists()` },
              kids: {
                $kidId: {
                  '.validate': `newData.val() === true && $kidId.matches(${KID_ID_RE}) && newData.parent().parent().parent().parent().child('kids').child($kidId).exists()`,
                },
              },
              t: { '.validate': TS },
              ...NO_OTHER,
            },
          },
          kids: {
            '.read': MEMBER,
            $kidId: {
              // Create/update: the device is registered for this kid after the write (so the first publish can claim
              // and create in one update). Delete: a device registered for her, or a parent.
              '.write': `auth != null && $kidId.matches(${KID_ID_RE}) && ((newData.exists() && newData.parent().parent().child('devices').child(auth.uid).child('kids').child($kidId).exists()) || (!newData.exists() && (${OWNS('$kidId')} || ${PARENT})))`,
              '.validate': "newData.hasChildren(['nick', 'recipe', 't'])",
              nick: { '.validate': re(NICK_RE) },
              recipe,
              // the shop pieces she owns (ids only): her sister's "send a gift" list leaves these out
              owned: {
                $item: { '.validate': `newData.val() === true && ${keyOneOf('$item', L.giftItems)}` },
              },
              t: { '.validate': TS },
              ...NO_OTHER,
            },
          },
          homes: {
            '.read': MEMBER,
            $kidId: {
              '.write': `${OWNS('$kidId')} || (!newData.exists() && ${PARENT})`,
              '.validate': "newData.hasChildren(['v', 'bg', 't'])",
              v: { '.validate': `${int(1, 99)}` },
              bg: { '.validate': oneOf(L.rooms) },
              items: {
                $i: {
                  '.validate': `$i.matches(/^[0-9]{1,2}$/) && newData.hasChildren(['id', 'x', 'y', 'flip'])`,
                  uid: { '.validate': re(ITEM_UID_RE) },
                  id: { '.validate': oneOf(L.furniture) },
                  x: { '.validate': num(0, COORD_MAX) },
                  y: { '.validate': num(0, COORD_MAX) },
                  z: { '.validate': int(0, 1000000) },
                  flip: { '.validate': 'newData.isBoolean()' },
                  ...NO_OTHER,
                },
              },
              seat: { '.validate': re(ITEM_UID_RE) }, // optional: she sits on that piece (T4.10)
              t: { '.validate': TS },
              ...NO_OTHER,
            },
          },
          presence: {
            $roomKidId: {
              '.read': MEMBER,
              $kidId: {
                // Only her own device moves her, in a home that exists in this family: her own any time, her sister's
                // only while the sister's "come in" pass is there (nobody lands in a room by surprise). She may always
                // leave; the room's girl may see a guest out; a parent may clean up.
                '.write': [
                  `(${OWNS('$kidId')} && (!newData.exists() || (${kidExists('$roomKidId')} && ($kidId === $roomKidId || ${LET_IN('$roomKidId', '$kidId')}))))`,
                  `(!newData.exists() && (${OWNS('$roomKidId')} || ${PARENT}))`,
                ].join(' || '),
                '.validate': "newData.hasChildren(['x', 'y', 'expr', 'recipe', 't'])",
                x: { '.validate': num(0, COORD_MAX) },
                y: { '.validate': num(0, COORD_MAX) },
                expr: { '.validate': oneOf(L.faces) },
                recipe,
                seat: { '.validate': re(ITEM_UID_RE) }, // optional (T4.10); null = removed = standing
                hop: { '.validate': int(0, 1000000) }, // optional (T5.2): a new value = she hopped
                t: { '.validate': TS },
                ...NO_OTHER,
              },
            },
          },
          knocks: {
            $hostKid: {
              // The host's devices see who is at her door; the guest's devices see their own knock (and the answer).
              '.read': OWNS('$hostKid'),
              $guestKid: {
                '.read': OWNS('$guestKid'),
                // The guest knocks (a new knock, never with an answer) or takes it back; the host may remove it (the
                // visit is over). A parent may clean up.
                '.write': [
                  `(${OWNS('$guestKid')} && $guestKid !== $hostKid && $guestKid.matches(${KID_ID_RE}) && ((!data.exists() && newData.exists() && !newData.hasChild('ans') && ${kidExists('$hostKid')}) || !newData.exists()))`,
                  `(!newData.exists() && (${OWNS('$hostKid')} || ${PARENT}))`,
                ].join(' || '),
                '.validate': "newData.hasChild('t')",
                t: { '.validate': TS },
                // only the host answers, once there is a knock: 'in' = come in (the pass), 'no' = not now
                ans: {
                  '.write': `${OWNS('$hostKid')} && data.parent().exists() && newData.exists()`,
                  '.validate': "newData.val() === 'in' || newData.val() === 'no'",
                },
                ...NO_OTHER,
              },
            },
          },
          gifts: inboxRule({ itemId: { '.validate': oneOf(L.giftItems) } }, "newData.hasChild('itemId')"),
          msgs: inboxRule(
            { phraseId: { '.validate': oneOf(L.phrases) }, stickerId: { '.validate': oneOf(L.stickers) } },
            "(newData.hasChild('phraseId') || newData.hasChild('stickerId'))",
          ),
          progress: {
            // Only parent devices read progress, anyone's. A girl's device never reads any, not even her own.
            '.read': PARENT,
            $kidId: {
              $date: {
                $uid: {
                  // One copy per device (so the same girl on two tablets never overwrites a day); a device writes only
                  // its own copy, for a kid it is registered for. A parent may delete.
                  '.write': `(auth != null && auth.uid === $uid && ${OWNS('$kidId')}) || (!newData.exists() && ${PARENT})`,
                  '.validate': `$date.matches(${DATE_RE}) && newData.hasChildren(['date', 'wordsMastered', 'minutes', 'items', 'firstTry', 'hints']) && newData.child('date').val() === $date`,
                  date: { '.validate': 'newData.isString()' },
                  stage: { '.validate': int(0, STAGE_MAX) },
                  wordsMastered: { '.validate': int(0, 100000) },
                  minutes: { '.validate': num(0, 1440) },
                  items: { '.validate': int(0, 100000) },
                  firstTry: { '.validate': int(0, 100000) },
                  hints: { '.validate': int(0, 1000000) },
                  realAcc: { '.validate': num(0, 1) },
                  nonsenseAcc: { '.validate': num(0, 1) },
                  hardest: {
                    $i: { '.validate': `$i.matches(/^[0-4]$/) && ${re(ITEM_ID_RE)}` },
                  },
                  ...NO_OTHER,
                },
              },
            },
          },
          ...NO_OTHER,
        },
      },
    },
  };
}

/** The exact text of app/database.rules.json. */
export const rulesText = () => JSON.stringify(buildRules(), null, 2) + '\n';
