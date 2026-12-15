import type { Furniture, Project, Room } from '../model/types';
import { furnitureRect, rectCenter, roomInnerRect, type Point, type Rect } from './geometry';

export const ROOM_SNAP_DISTANCE = 20;
export const WALL_SNAP_DISTANCE = 10;
/** Gap (cm) under which a furniture edge is considered against a wall. */
export const WALL_CONTACT_DISTANCE = 5;

/** Inner rect of the room containing the center of `rect`. */
function roomAround(project: Project, rect: Rect): Rect | undefined {
  const center = rectCenter(rect);
  return project.rooms
    .map(roomInnerRect)
    .find((r) => center.x >= r.minX && center.x <= r.maxX && center.y >= r.minY && center.y <= r.maxY);
}

/** Smallest correction (within `threshold`) that aligns one of `edges` with one of `targets`, or 0. */
function bestCorrection(edges: number[], targets: number[], threshold: number): number {
  let best = 0;
  let bestDistance = threshold;
  for (const edge of edges) {
    for (const target of targets) {
      const distance = Math.abs(target - edge);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = target - edge;
      }
    }
  }
  return best;
}

/** Snaps a room so its walls merge with (or align with) other rooms' walls. */
export function snapRoomPosition(project: Project, room: Room, position: Point): Point {
  const t = project.wallThickness;
  const others = project.rooms.filter((r) => r.id !== room.id).map(roomInnerRect);
  const minX = position.x;
  const maxX = position.x + room.width;
  const minY = position.y;
  const maxY = position.y + room.length;
  const dx = bestCorrection(
    [minX, maxX],
    others.flatMap((r) => [r.maxX + t, r.minX - t, r.minX, r.maxX]),
    ROOM_SNAP_DISTANCE,
  );
  const dy = bestCorrection(
    [minY, maxY],
    others.flatMap((r) => [r.maxY + t, r.minY - t, r.minY, r.maxY]),
    ROOM_SNAP_DISTANCE,
  );
  return { x: position.x + dx, y: position.y + dy };
}

/** Correction that sticks a footprint to the inner faces of the room containing its center. */
export function wallSnapCorrection(project: Project, rect: Rect): Point {
  const room = roomAround(project, rect);
  if (!room) return { x: 0, y: 0 };
  return {
    x: bestCorrection([rect.minX, rect.maxX], [room.minX, room.maxX], WALL_SNAP_DISTANCE),
    y: bestCorrection([rect.minY, rect.maxY], [room.minY, room.maxY], WALL_SNAP_DISTANCE),
  };
}

/** Applies a size change to a piece; an edge against a wall stays where it was, so it grows away from the wall. */
export function resizeAgainstWalls(
  project: Project,
  item: Furniture,
  resize: (item: Furniture) => void,
): void {
  const before = furnitureRect(item);
  const room = roomAround(project, before);
  resize(item);
  if (!room) return;
  const after = furnitureRect(item);
  const against = (edge: number, wall: number) => Math.abs(edge - wall) <= WALL_CONTACT_DISTANCE;
  if (against(before.minX, room.minX)) item.x += before.minX - after.minX;
  else if (against(before.maxX, room.maxX)) item.x += before.maxX - after.maxX;
  if (against(before.minY, room.minY)) item.y += before.minY - after.minY;
  else if (against(before.maxY, room.maxY)) item.y += before.maxY - after.maxY;
}
