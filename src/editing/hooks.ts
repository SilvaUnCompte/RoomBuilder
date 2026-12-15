import { targetKey, type EditorState, type Target } from '../model/EditorState';
import { createOpening } from '../model/factories';
import { clampOpening, findFurniture, findRoom } from '../model/mutations';
import type { Store } from '../model/Store';
import { deleteTarget } from '../model/targets';
import type { OpeningType, Room, WallSide } from '../model/types';
import type { DragHandler, InteractionHooks } from '../scene/Interaction';
import { focusOpeningFields } from '../ui/cards';
import { openContextMenu } from '../ui/ContextMenu';
import {
  WALL_SIDES,
  furnitureRect,
  normalizeAngle,
  rotationRingRadius,
  wallFrame,
  type Point,
} from '../utils/geometry';
import { snapRoomPosition, wallSnapCorrection } from '../utils/snapping';

/** Distance (cm) from the ring within which a press grabs it. */
const RING_GRAB_TOLERANCE = 15;

const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;

/** Wall of the room closest to a plan point, with the distance along that wall. */
function nearestWall(room: Room, point: Point): { side: WallSide; along: number } {
  let best = { side: 'N' as WallSide, along: 0, distance: Infinity };
  for (const side of WALL_SIDES) {
    const frame = wallFrame(room, side);
    const relative = { x: point.x - frame.start.x, y: point.y - frame.start.y };
    const along = dot(relative, frame.dir);
    const distance = Math.abs(dot(relative, frame.inward)) + Math.max(0, -along, along - frame.length);
    if (distance < best.distance) best = { side, along, distance };
  }
  return best;
}

const contains = (room: Room, p: Point) =>
  p.x >= room.x && p.x <= room.x + room.width && p.y >= room.y && p.y <= room.y + room.length;

/** Editing behaviour plugged into the canvas interaction: context menus and drags. */
export function createEditingHooks(store: Store, editor: EditorState): InteractionHooks {
  const addOpening = (roomId: string, side: WallSide, type: OpeningType, point: Point) => {
    let openingId = '';
    store.update((project) => {
      const room = findRoom(project, roomId);
      if (!room) return;
      const frame = wallFrame(room, side);
      const along = dot({ x: point.x - frame.start.x, y: point.y - frame.start.y }, frame.dir);
      const opening = createOpening(type, side, 0);
      if (type === 'opening') opening.height = room.height;
      opening.offset = Math.round(along - opening.width / 2);
      clampOpening(room, opening);
      room.openings.push(opening);
      openingId = opening.id;
    });
    editor.set({ selected: { kind: 'opening', roomId, openingId } });
  };

  const roomDrag = (roomId: string, start: Point): DragHandler | undefined => {
    const room = findRoom(store.state, roomId);
    if (!room) return undefined;
    const origin = { x: room.x, y: room.y };
    // Furniture standing in the room moves with it.
    const carried = store.state.furniture
      .filter((f) => contains(room, f))
      .map((f) => ({ id: f.id, x: f.x, y: f.y }));
    return {
      move: (point) =>
        store.update((project) => {
          const target = findRoom(project, roomId)!;
          const snapped = snapRoomPosition(project, target, {
            x: Math.round(origin.x + point.x - start.x),
            y: Math.round(origin.y + point.y - start.y),
          });
          target.x = snapped.x;
          target.y = snapped.y;
          for (const item of carried) {
            const f = findFurniture(project, item.id);
            if (f) Object.assign(f, { x: item.x + snapped.x - origin.x, y: item.y + snapped.y - origin.y });
          }
        }),
    };
  };

  const furnitureDrag = (furnitureId: string, start: Point): DragHandler | undefined => {
    const item = findFurniture(store.state, furnitureId);
    if (!item) return undefined;
    const origin = { x: item.x, y: item.y };
    return {
      move: (point) => {
        editor.set({ linksOf: { kind: 'furniture', furnitureId } });
        store.update((project) => {
          const target = findFurniture(project, furnitureId)!;
          target.x = Math.round(origin.x + point.x - start.x);
          target.y = Math.round(origin.y + point.y - start.y);
          const correction = wallSnapCorrection(project, furnitureRect(target));
          target.x += correction.x;
          target.y += correction.y;
        });
      },
    };
  };

  /** Drags the rotation ring in 1° steps, when the press is on it. */
  const rotationDrag = (furnitureId: string, start: Point): DragHandler | undefined => {
    const item = findFurniture(store.state, furnitureId);
    if (!item) return undefined;
    const distance = Math.hypot(start.x - item.x, start.y - item.y);
    if (Math.abs(distance - rotationRingRadius(item)) > RING_GRAB_TOLERANCE) return undefined;
    const angleOf = (p: Point) => (Math.atan2(p.y - item.y, p.x - item.x) * 180) / Math.PI;
    const origin = item.rotation - angleOf(start);
    return {
      move: (point) =>
        store.update((project) => {
          const target = findFurniture(project, furnitureId);
          if (target) target.rotation = normalizeAngle(Math.round(origin + angleOf(point)));
        }),
    };
  };

  const openingDrag = (
    target: Extract<Target, { kind: 'opening' }>,
    start: Point,
  ): DragHandler | undefined => {
    const room = findRoom(store.state, target.roomId);
    const opening = room?.openings.find((o) => o.id === target.openingId);
    if (!room || !opening) return undefined;
    // Keeps the grabbed point under the cursor while sliding along the same wall.
    let grab = nearestWall(room, start).along - opening.offset;
    return {
      move: (point) => {
        editor.set({ linksOf: target });
        store.update((project) => {
          const r = findRoom(project, target.roomId)!;
          const o = r.openings.find((x) => x.id === target.openingId)!;
          const { side, along } = nearestWall(r, point);
          if (side !== o.wall) {
            o.wall = side;
            grab = o.width / 2;
          }
          o.offset = Math.round(along - grab);
          clampOpening(r, o);
        });
      },
    };
  };

  const isSelected = (target: Target) => targetKey(editor.state.selected) === targetKey(target);

  return {
    dragFor(target, start) {
      const { mode, focusedRoomId, rotating } = editor.state;
      const ring = rotating?.kind === 'furniture' && rotationDrag(rotating.furnitureId, start);
      if (ring) return ring;
      if (!target) return undefined;
      if (mode === 'room' && target.kind === 'room' && target.roomId === focusedRoomId)
        return roomDrag(target.roomId, start);
      if (mode === 'furniture' && target.kind === 'furniture' && isSelected(target)) {
        return furnitureDrag(target.furnitureId, start);
      }
      if (mode === 'room' && target.kind === 'opening' && isSelected(target))
        return openingDrag(target, start);
      return undefined;
    },

    onContextMenu(target, clientX, clientY) {
      if (target?.kind !== 'furniture') return;
      editor.set({ selected: target });
      openContextMenu(clientX, clientY, [
        { label: 'Show dimensions', onClick: () => editor.set({ linksOf: target }) },
        { label: 'Rotate', onClick: () => editor.set({ rotating: target }) },
      ]);
    },

    onClick(target, point, clientX, clientY) {
      if (target?.kind === 'wall' && point) {
        const add = (type: OpeningType) => () => addOpening(target.roomId, target.side, type, point);
        openContextMenu(clientX, clientY, [
          { label: 'Add a window', onClick: add('window') },
          { label: 'Add a door', onClick: add('door') },
          { label: 'Add a wall-less opening', onClick: add('opening') },
          { label: 'Add an electrical outlet', onClick: add('outlet') },
        ]);
      } else if (target?.kind === 'opening') {
        openContextMenu(clientX, clientY, [
          { label: 'Resize', onClick: focusOpeningFields },
          { label: 'Show links', onClick: () => editor.set({ linksOf: target }) },
          {
            label: 'Delete',
            danger: true,
            onClick: () => {
              store.update((project) => deleteTarget(project, target));
              editor.clearSelection();
            },
          },
        ]);
      }
    },
  };
}
