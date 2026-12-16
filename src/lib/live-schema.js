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
//   matches/{hostKid}/{guestKid}  {game, t, ans?, moves?: {n: move}}  a word game together (T5.4d): the host asks (creates
//                             {game, t}), the guest answers ans 'in' or 'no', then both append their own moves (MATCH_MOVES
//                             below), never edited. Either girl removes it; both sides arm onDisconnect removes.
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

// ---- the moves of a match (T5.4d) ---------------------------------------------------------------------------------------
// What each word game may send, field by field (the moves themselves: src/play/<game>.js). The rules are built from this
// table and moveFrom() reads a move back with it, so a new move type or field is added here and nowhere else (then
// `npm run rules` and a rules deploy). No text of hers, no stage: a tile is 1-4 small letters, an id is id-shaped, a
// place is a small whole number.
//   { re, max? } a string   { int: [lo, hi] }   { list: kind, min, max }   { row: [kind, ...] } exactly these   { of: { field: kind } }
export const MOVES_MAX = 200; // the longest round is 14 moves; the rest is room for new tiles on the board, which are free
const at = (max) => ({ int: [0, max - 1] });
const TILE = { re: /^[a-z]{1,4}$/ };
const DICE = at(2 ** 31);
const idList = (max) => ({ re: /^[a-z0-9]{2,4}(\.[a-z0-9]{2,4})*$/, max });
export const MATCH_MOVES = Object.freeze({
  board: {
    deal: { rack: { list: TILE, min: 6, max: 6 } },
    play: { at: { list: { row: [at(6), at(49)] }, min: 1, max: 6 }, draw: { list: TILE, min: 1, max: 6 } },
    swap: { draw: { list: TILE, min: 6, max: 6 } },
    pass: {},
  },
  garden: {
    deal: { ids: { list: { re: /^[a-z0-9]{2,4}$/ }, min: 1, max: 130 }, r: DICE },
    grow: { use: { list: at(8), min: 1, max: 8 } },
  },
  guess: {
    deal: { pool: { list: { of: { w: { re: /^[a-z]{2,8}$/ }, t: { re: /^[a-z]{1,4}(-[a-z]{1,4}){7}$/ } } }, min: 1, max: 8 }, r: DICE },
    clue: { card: at(3), send: { list: at(6), min: 1, max: 3 } },
    fill: { use: { list: at(8), min: 1, max: 8 } },
  },
  rhyme: {
    deal: { ids: idList(900), f: at(1000), r: DICE },
    hit: { card: at(4) },
  },
  silly: {
    deal: { who: idList(300), did: idList(300), where: idList(300), f: { row: [at(1000), at(1000), at(1000)] }, r: DICE },
    build: { who: at(3), did: at(3), where: at(3) },
    read: { pic: at(3) },
  },
});

/** A list as the database gives it back (an array, or an object with the keys 0, 1, 2 ...) -> an array, or null. */
export function listFrom(v) {
  if (!v || typeof v !== 'object') return null;
  const out = Array.from({ length: Object.keys(v).length }, (_, i) => v[i]);
  return out.some((x) => x == null) ? null : out;
}
function valueFrom(kind, v) {
  if (kind.list || kind.row) {
    const list = listFrom(v)?.map((x, i) => valueFrom(kind.list ?? kind.row[i] ?? {}, x));
    return list && !list.includes(null) && (!kind.row || list.length === kind.row.length) ? list : null;
  }
  if (kind.of) return fieldsFrom(kind.of, v);
  return typeof v === (kind.re ? 'string' : 'number') ? v : null;
}
function fieldsFrom(fields, v) {
  const out = Object.entries(fields).map(([k, kind]) => [k, valueFrom(kind, v?.[k])]);
  return out.some(([, x]) => x === null) ? null : Object.fromEntries(out);
}
/** A move read from the database -> the very object the other tablet played (same fields, same order), or null. */
export function moveFrom(game, v) {
  const fields = MATCH_MOVES[game]?.[v?.type];
  const own = fields && fieldsFrom(fields, v);
  return own ? { type: v.type, ...own, n: v.n, seat: v.seat } : null;
}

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

/** The keys 0 .. max-1 of a list. */
const placeRe = (max) => {
  if (max <= 10) return `/^[0-${max - 1}]$/`;
  if (max < 110 || max > 200 || max % 10) throw new Error(`live-schema: a list of ${max}`);
  return `/^([1-9]?[0-9]|1[0-${max / 10 - 11}][0-9])$/`;
};
const keys = (n) => `[${Array.from({ length: n }, (_, i) => `'${i}'`).join(', ')}]`;
/** What a value of this kind must be, without what is inside it. */
const kindIs = (k) => {
  if (k.re) return re(k.re) + (k.max ? ` && newData.val().length <= ${k.max}` : '');
  if (k.int) return int(...k.int);
  return `newData.hasChildren(${k.of ? `[${Object.keys(k.of).map((f) => `'${f}'`).join(', ')}]` : keys(k.row?.length ?? k.min)})`;
};
const kindKey = (k) => JSON.stringify(k, (_, v) => (v instanceof RegExp ? String(v) : v));
/**
 * The rule of one place in a move. uses = [{ game, type, kind }]: the moves that have something there; up = how far the move
 * is above it. Where several moves share a field name, each is held to its own kind.
 */
function placeRule(uses, up) {
  const move = `newData${'.parent()'.repeat(up)}`;
  const kinds = [...new Set(uses.map((u) => kindKey(u.kind)))];
  const is = kinds.map((k) => {
    const own = uses.filter((u) => kindKey(u.kind) === k);
    const who = own.map((u) => `(${move}.child('type').val() === '${u.type}' && ${move}.parent().parent().child('game').val() === '${u.game}')`).join(' || ');
    return up > 1 && kinds.length === 1 ? kindIs(own[0].kind) : `((${who}) && ${kindIs(own[0].kind)})`;
  });
  const inside = {};
  const lists = uses.flatMap((u) => (u.kind.list ? [{ ...u, kind: u.kind.list, max: u.kind.max }] : (u.kind.row ?? []).map((kind, i) => ({ ...u, kind, i, max: u.kind.row.length }))));
  if (lists.some((u) => u.i !== undefined)) lists.forEach((u) => { inside[u.i] = placeRule([u], up + 1); }); // a row: every place has its own kind
  else if (lists.length) {
    const rule = placeRule(lists, up + 1);
    inside.$i = { ...rule, '.validate': `$i.matches(${placeRe(Math.max(...lists.map((u) => u.max)))}) && ${rule['.validate']}` };
  }
  const fields = uses.flatMap((u) => Object.entries(u.kind.of ?? {}).map(([f, kind]) => ({ ...u, f, kind })));
  for (const f of new Set(fields.map((u) => u.f))) inside[f] = placeRule(fields.filter((u) => u.f === f), up + 1);
  return { '.validate': is.join(' || '), ...inside, ...(Object.keys(inside).length && !inside.$i ? NO_OTHER : {}) };
}

/** matches/{host}/{guest}/moves: appended in order, each by the girl whose seat it is, never touched again. */
function movesRule() {
  const all = Object.entries(MATCH_MOVES).flatMap(([game, types]) => Object.entries(types).map(([type, fields]) => ({ game, type, fields })));
  const names = [...new Set(all.flatMap((m) => Object.keys(m.fields)))];
  const match = 'data.parent().parent()';
  return {
    $n: {
      '.write': [
        '!data.exists() && newData.exists()',
        `${match}.child('ans').val() === 'in'`,
        "($n === '0' || data.parent().child((newData.child('n').val() - 1) + '').exists())",
        `((newData.child('seat').val() === 0 && ${OWNS('$hostKid')}) || (newData.child('seat').val() === 1 && ${OWNS('$guestKid')}))`,
      ].join(' && '),
      '.validate': `$n.matches(${placeRe(MOVES_MAX)}) && newData.hasChildren(['n', 'seat', 'type']) && (${all.map(({ game, type, fields }) => {
        const need = Object.keys(fields);
        return `(newData.child('type').val() === '${type}' && newData.parent().parent().child('game').val() === '${game}'${need.length ? ` && newData.hasChildren([${need.map((f) => `'${f}'`).join(', ')}])` : ''})`;
      }).join(' || ')})`,
      n: { '.validate': "newData.isNumber() && newData.val() + '' === $n" },
      seat: { '.validate': 'newData.val() === 0 || newData.val() === 1' },
      type: { '.validate': 'newData.isString()' }, // which ones: see above
      ...Object.fromEntries(names.map((f) => [f, placeRule(all.filter((m) => m.fields[f]).map(({ game, type, fields }) => ({ game, type, kind: fields[f] })), 1)])),
      ...NO_OTHER,
    },
  };
}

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
          matches: {
            $hostKid: {
              $guestKid: {
                // The two girls' devices and nobody else. Nothing is granted above: nobody can list who plays with whom.
                '.read': `${OWNS('$hostKid')} || ${OWNS('$guestKid')}`,
                // The host asks (a new match, with no answer and no moves yet); either girl ends it. A parent may clean up.
                '.write': [
                  `(${OWNS('$hostKid')} && $guestKid !== $hostKid && !data.exists() && newData.exists() && !newData.hasChild('ans') && !newData.hasChild('moves') && ${kidExists('$guestKid')})`,
                  `(!newData.exists() && (${OWNS('$hostKid')} || ${OWNS('$guestKid')} || ${PARENT}))`,
                ].join(' || '),
                '.validate': "newData.hasChildren(['game', 't'])",
                game: { '.validate': oneOf(Object.keys(MATCH_MOVES)) },
                t: { '.validate': TS },
                // only the guest answers, once
                ans: {
                  '.write': `${OWNS('$guestKid')} && data.parent().exists() && !data.exists() && newData.exists()`,
                  '.validate': "newData.val() === 'in' || newData.val() === 'no'",
                },
                moves: movesRule(),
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
