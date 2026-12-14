// The room's state and its pointer drags (PLAN T2.3). One hook so the stage, the drawer and the buttons share it.
//
//   const r = useRoom(profileId);
//   r.room, r.selected (uid|null), r.dragging (uid|null), r.canUndo, r.stageRef (attach to the stage element)
//   r.cam                          the camera (camera.js): the room is three screens wide, she sees one
//   r.panned, r.markPanned()       has she ever panned the room (the "there is more room" cue goes once she has)
//   r.pickItem(event, item)        pointerdown on a placed item: tap selects, drag moves it
//   r.pickTile(event, furnitureId) pointerdown on a drawer tile: drag out places it, tap adds it
//   r.addTile(furnitureId)         keyboard route for a tile
//   r.deselect(), r.flip(), r.stash() (back to the drawer), r.undo(), r.setBg(roomId)
//   r.setSeat(uid|null)            she sits on / gets off a piece (T4.10): saved with the layout, not an undo step
// Every committed change is saved at once (saveRoom), so leaving the screen never loses a layout.
// Pointer Events on window: one code path for finger, pen and mouse; the stage has touch-action: none.
// A piece dragged near a screen edge scrolls the room under it (cam.edge); a tapped tile lands mid-screen.
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { furniture, loadRoom, makeItem, saveRoom, snap, validSeat } from '../../lib/room.js';
import { profileStore } from '../../lib/store.js';
import { createCamera } from './camera.js';
import { say } from '../../lib/audio.js';

export const MOVE_PX = 6; // a press that moves less than this is a tap
const UNDO_DEPTH = 30;

export function useRoom(profileId) {
  const [room, setRoomState] = useState(() => loadRoom(profileId));
  const [selected, setSelected] = useState(null);
  const [dragging, setDragging] = useState(null);
  const [undoDepth, setUndoDepth] = useState(0);
  const stageRef = useRef(null);
  const roomRef = useRef(room); // the latest room for handlers attached to window
  const undoStack = useRef([]);
  const drag = useRef(null);
  const cleanup = useRef(null);
  const camRef = useRef(null);
  if (!camRef.current) camRef.current = createCamera();
  const cam = camRef.current;
  const [panned, setPanned] = useState(() => !!profileStore(profileId).get('room-panned', false));
  const pannedRef = useRef(panned);
  const markPanned = () => {
    if (pannedRef.current) return;
    pannedRef.current = true;
    setPanned(true);
    profileStore(profileId).set('room-panned', true);
  };

  const setRoom = (r) => {
    roomRef.current = r;
    setRoomState(r);
  };
  const commit = (before, after) => {
    undoStack.current = [...undoStack.current, before].slice(-UNDO_DEPTH);
    setUndoDepth(undoStack.current.length);
    saveRoom(profileId, after);
    setRoom(after);
  };

  const toUnits = (cx, cy) => cam.toUnits(cx, cy);
  const replaceItem = (r, item) => ({ ...r, items: r.items.map((i) => (i.uid === item.uid ? item : i)) });

  const stopListening = () => {
    cam.edgeStop();
    cleanup.current?.();
    cleanup.current = null;
    drag.current = null;
  };
  useEffect(() => stopListening, []);

  const listen = (onMove, onUp) => {
    const up = (e) => onUp(e, e.type === 'pointercancel');
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    cleanup.current = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  };

  const finishDrag = (d) => {
    cam.eatNext();
    setDragging(null);
    commit(d.before, roomRef.current);
  };

  const pickItem = useCallback((e, item) => {
    if (e.button > 0 || drag.current) return;
    e.stopPropagation();
    const d = { kind: 'item', uid: item.uid, sx: e.clientX, sy: e.clientY, started: false, before: roomRef.current, ox: item.x, oy: item.y, id: e.pointerId, s: toUnits(e.clientX, e.clientY), cx: e.clientX, cy: e.clientY };
    drag.current = d;
    // the piece follows the finger in room units, so it stays under it while the room scrolls at the edge
    const moveTo = () => {
      const a = toUnits(d.cx, d.cy);
      const cur = roomRef.current.items.find((i) => i.uid === d.uid);
      if (cur) setRoom(replaceItem(roomRef.current, snap({ ...cur, x: d.ox + a.x - d.s.x, y: d.oy + a.y - d.s.y })));
    };
    listen(
      (ev) => {
        if (ev.pointerId !== d.id) return;
        if (!d.started) {
          if (Math.hypot(ev.clientX - d.sx, ev.clientY - d.sy) < MOVE_PX) return;
          d.started = true;
          setSelected(d.uid);
          setDragging(d.uid);
        }
        d.cx = ev.clientX;
        d.cy = ev.clientY;
        moveTo();
        cam.edge(ev.clientX, moveTo);
      },
      (ev, cancelled) => {
        if (ev.pointerId !== d.id) return;
        stopListening();
        if (d.started) {
          if (cancelled) { setRoom(d.before); setDragging(null); } else finishDrag(d);
        } else if (!cancelled) setSelected((s) => (s === d.uid ? null : d.uid));
      },
    );
  }, []);

  // Where a tapped tile lands: around the middle of the screen (a spread of +-240 units so pieces do not stack).
  const dropX = (n) => cam.centre() - 240 + ((n * 137) % 480);
  const addAt = (furnId, x, y) => {
    const r = roomRef.current;
    const item = makeItem(r, furnId, x, y);
    if (!item) { say('The room is full!'); return null; }
    return { item, next: { ...r, items: [...r.items, item] } };
  };

  const pickTile = useCallback((e, furnId) => {
    if (e.button > 0 || drag.current) return;
    const d = { kind: 'tile', furnId, sx: e.clientX, sy: e.clientY, started: false, before: roomRef.current, uid: null, id: e.pointerId, touch: e.pointerType !== 'mouse' };
    drag.current = d;
    listen(
      (ev) => {
        if (ev.pointerId !== d.id) return;
        const dx = ev.clientX - d.sx;
        const dy = ev.clientY - d.sy;
        if (!d.started) {
          // A finger going sideways scrolls the drawer (the browser takes it and sends pointercancel); going up pulls
          // the piece out. A mouse pulls out in any direction.
          const out = d.touch ? dy < -10 && Math.abs(dy) > Math.abs(dx) : Math.hypot(dx, dy) > MOVE_PX;
          if (!out) return;
          const f = furniture(d.furnId);
          const p = toUnits(ev.clientX, ev.clientY);
          const added = addAt(d.furnId, p.x, p.y + f.h / 2);
          if (!added) { stopListening(); return; }
          d.started = true;
          d.uid = added.item.uid;
          setRoom(added.next);
          setSelected(d.uid);
          setDragging(d.uid);
        }
        d.cx = ev.clientX;
        d.cy = ev.clientY;
        const moveTo = () => {
          const f = furniture(d.furnId);
          const p = toUnits(d.cx, d.cy);
          const cur = roomRef.current.items.find((i) => i.uid === d.uid);
          if (cur) setRoom(replaceItem(roomRef.current, snap({ ...cur, x: p.x, y: p.y + f.h / 2 })));
        };
        moveTo();
        cam.edge(ev.clientX, moveTo);
      },
      (ev, cancelled) => {
        if (ev.pointerId !== d.id) return;
        stopListening();
        if (d.started) {
          if (cancelled) { setRoom(d.before); setDragging(null); setSelected(null); } else finishDrag(d);
        } else if (!cancelled) {
          // A tap: the piece appears in the middle of the floor she can see, a little apart from the last one.
          const added = addAt(d.furnId, dropX(roomRef.current.items.length), 540);
          if (added) { commit(d.before, added.next); setSelected(added.item.uid); }
        }
      },
    );
  }, []);

  // Keyboard (Enter/Space on a tile fires click with detail 0): the same as a tap.
  const addTile = (furnId) => {
    const before = roomRef.current;
    const added = addAt(furnId, dropX(before.items.length), 540);
    if (added) { commit(before, added.next); setSelected(added.item.uid); }
  };

  const withSelected = (fn) => {
    const r = roomRef.current;
    const it = r.items.find((i) => i.uid === selected);
    if (it) fn(r, it);
  };
  const flip = () => withSelected((r, it) => commit(r, replaceItem(r, snap({ ...it, flip: !it.flip }))));
  const stash = () =>
    withSelected((r, it) => {
      // she was on it: she stands where it was (Stage keeps her standing spot in front of her seat)
      commit(r, { ...r, items: r.items.filter((i) => i.uid !== it.uid), seat: r.seat === it.uid ? null : r.seat ?? null });
      setSelected(null);
    });
  const undo = () => {
    const popped = undoStack.current.pop();
    if (!popped) return;
    // Undo is for the furniture. Where she sits changes outside it (live mode), so a snapshot's seat may be old: she
    // stays where she is now, unless that piece is not in the restored layout.
    const prev = { ...popped, seat: validSeat(popped.items, roomRef.current.seat) };
    setUndoDepth(undoStack.current.length);
    saveRoom(profileId, prev);
    setRoom(prev);
    setSelected((s) => (prev.items.some((i) => i.uid === s) ? s : null));
  };
  const deselect = () => setSelected(null);
  /** A different wall-and-floor backdrop (one she owns). Saved at once, undoable like any change. */
  const setBg = (bg) => {
    const r = roomRef.current;
    if (r.bg !== bg) commit(r, { ...r, bg });
  };

  /** She sits on piece `uid` (or stands: null). Saved at once; not an undo step (sitting is play, not decorating). */
  const setSeat = (uid) => {
    const r = roomRef.current;
    const seat = validSeat(r.items, uid);
    if ((r.seat ?? null) === seat) return;
    const next = { ...r, seat };
    saveRoom(profileId, next);
    setRoom(next);
  };

  return { room, selected, dragging, canUndo: undoDepth > 0, stageRef, cam, panned, markPanned, pickItem, pickTile, addTile, deselect, flip, stash, undo, setBg, setSeat };
}
