import type { Project, Room, WallSide } from '../model/types';
import { wallFrame } from './geometry';
import { cutsWall } from './openings';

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

/**
 * Openings of neighbouring rooms that go through the wall shared with `room` on `side`,
 * expressed as [from, to] distances along `room`'s own wall.
 */
export function neighbourOpeningSpans(project: Project, room: Room, side: WallSide): [number, number][] {
  const frame = wallFrame(room, side);
  const horizontal = side === 'N' || side === 'S';
  const spans: [number, number][] = [];
  for (const other of project.rooms) {
    if (!sharesWall(room, other, side, project.wallThickness)) continue;
    const otherStart = horizontal ? other.x : other.y;
    const ownStart = horizontal ? frame.start.x : frame.start.y;
    for (const opening of other.openings) {
      if (opening.wall !== OPPOSITE[side] || !cutsWall(opening)) continue;
      const from = otherStart + opening.offset - ownStart;
      spans.push([from, from + opening.width]);
    }
  }
  return spans;
}
