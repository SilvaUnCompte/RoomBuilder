import type { Opening, Project, Room, WallSide } from '../model/types';
import { wallFrame } from './geometry';
import { cutsWall, openingSpan } from './openings';

const OPPOSITE: Record<WallSide, WallSide> = { N: 'S', S: 'N', E: 'W', W: 'E' };
const EPSILON = 0.5;

/** True when `other` sits right behind `room`'s wall `side`, separated by exactly one wall thickness. */
export function sharesWall(room: Room, other: Room, side: WallSide, thickness: number): boolean {
  if (room.id === other.id) return false;
  const near = (a: number, b: number) => Math.abs(a - b) < EPSILON;
  const overlapX = room.x < other.x + other.width && other.x < room.x + room.width;
  const overlapY = room.y < other.y + other.length && other.y < room.y + room.length;
  switch (side) {
    case 'N':
      return overlapX && near(other.y + other.length + thickness, room.y);
    case 'S':
      return overlapX && near(room.y + room.length + thickness, other.y);
    case 'W':
      return overlapY && near(other.x + other.width + thickness, room.x);
    case 'E':
      return overlapY && near(room.x + room.width + thickness, other.x);
  }
}

/** Part of a wall an opening goes through, as distances along that wall. */
export interface WallHole {
  from: number;
  to: number;
  opening: Opening;
}

/** Holes in a wall, sorted: its own openings and those of the neighbours sharing it. */
export function wallHoles(project: Project, room: Room, side: WallSide): WallHole[] {
  const frame = wallFrame(room, side);
  const horizontal = side === 'N' || side === 'S';
  const holes: WallHole[] = [];
  for (const opening of room.openings) {
    if (opening.wall !== side || !cutsWall(opening)) continue;
    const [from, to] = openingSpan(opening, frame);
    holes.push({ from, to, opening });
  }
  for (const other of project.rooms) {
    if (!sharesWall(room, other, side, project.wallThickness)) continue;
    const otherStart = horizontal ? other.x : other.y;
    const ownStart = horizontal ? frame.start.x : frame.start.y;
    for (const opening of other.openings) {
      if (opening.wall !== OPPOSITE[side] || !cutsWall(opening)) continue;
      const from = otherStart + opening.offset - ownStart;
      holes.push({ from, to: from + opening.width, opening });
    }
  }
  return holes.sort((a, b) => a.from - b.from);
}

/** [from, to] parts of a wall left standing between its holes; `isHole` can ignore some openings. */
export function solidSpans(
  project: Project,
  room: Room,
  side: WallSide,
  isHole: (opening: Opening) => boolean = () => true,
): [number, number][] {
  // N/S walls cover the corners so the outline is closed.
  const extension = side === 'N' || side === 'S' ? project.wallThickness : 0;
  const end = wallFrame(room, side).length + extension;
  const solids: [number, number][] = [];
  let cursor = -extension;
  for (const { from, to } of wallHoles(project, room, side).filter((hole) => isHole(hole.opening))) {
    if (from > cursor) solids.push([cursor, from]);
    cursor = Math.max(cursor, to);
  }
  if (end > cursor) solids.push([cursor, end]);
  return solids;
}
