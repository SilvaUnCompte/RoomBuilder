import { normalizeAngle, wallFrame } from '../utils/geometry';
import { createId } from './factories';
import type { Furniture, Opening, Project, Room } from './types';

const DUPLICATE_OFFSET = 30;

export const findRoom = (project: Project, roomId: string | undefined): Room | undefined =>
  project.rooms.find((r) => r.id === roomId);

export const findFurniture = (project: Project, furnitureId: string | undefined): Furniture | undefined =>
  project.furniture.find((f) => f.id === furnitureId);

export const findOpening = (room: Room | undefined, openingId: string): Opening | undefined =>
  room?.openings.find((o) => o.id === openingId);

/** Keeps an opening inside its wall (shrinks it if the wall is too short). */
export function clampOpening(room: Room, opening: Opening): void {
  const length = wallFrame(room, opening.wall).length;
  opening.width = Math.min(opening.width, length);
  opening.offset = Math.min(Math.max(0, opening.offset), length - opening.width);
  if (opening.sillHeight !== undefined)
    opening.height = Math.min(opening.height, room.height - (opening.sillHeight ?? 0));
  else opening.height = Math.min(opening.height, room.height);
}

export function clampAllOpenings(room: Room): void {
  for (const opening of room.openings) clampOpening(room, opening);
}

export function duplicateRoom(project: Project, room: Room): Room {
  const copy: Room = {
    ...structuredClone(room),
    id: createId(),
    name: `${room.name} (copy)`,
    x: room.x + room.width + project.wallThickness + DUPLICATE_OFFSET,
  };
  for (const opening of copy.openings) opening.id = createId();
  project.rooms.push(copy);
  return copy;
}

export function deleteRoom(project: Project, roomId: string): void {
  project.rooms = project.rooms.filter((r) => r.id !== roomId);
}

export function duplicateFurniture(project: Project, item: Furniture): Furniture {
  const copy: Furniture = {
    ...item,
    id: createId(),
    name: `${item.name} (copy)`,
    x: item.x + DUPLICATE_OFFSET,
    y: item.y + DUPLICATE_OFFSET,
  };
  project.furniture.push(copy);
  return copy;
}

export function rotateFurniture(item: Furniture): void {
  item.rotation = normalizeAngle(item.rotation + 90);
}

/** Snaps the rotation to the nearest quarter turn. */
export function snapFurnitureRotation(item: Furniture): void {
  item.rotation = normalizeAngle(Math.round(item.rotation / 90) * 90);
}
