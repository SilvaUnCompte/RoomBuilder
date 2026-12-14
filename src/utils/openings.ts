import type { Opening } from '../model/types';
import { pointOnWall, rectFromPoints, type Point, type Rect, type WallFrame } from './geometry';

/** [from, to] distances of an opening along its wall, kept inside the wall. */
export function openingSpan(opening: Opening, frame: WallFrame): [number, number] {
  const start = Math.max(0, opening.offset);
  return [start, Math.min(frame.length, start + opening.width)];
}

/** Rect of the wall thickness between two distances along the wall. */
export function wallSliceRect(frame: WallFrame, from: number, to: number, thickness: number): Rect {
  return rectFromPoints(pointOnWall(frame, from), pointOnWall(frame, to, -thickness));
}

export interface DoorSwing {
  hinge: Point;
  /** Free edge of the leaf when the door is closed. */
  closed: Point;
  /** Free edge of the leaf when the door is open at 90°. */
  open: Point;
}

/** Outlets sit on the wall face; every other opening goes through the wall. */
export const cutsWall = (opening: Opening): boolean => opening.type !== 'outlet';

/**
 * Leaf geometry of a door: one leaf, or two half-width leaves hinged at both ends for a double door.
 * The hinge side is given as seen from inside the room, facing the wall.
 */
export function doorSwings(door: Opening, frame: WallFrame, thickness: number): DoorSwing[] {
  const [from, to] = openingSpan(door, frame);
  const leaf = (start: number, end: number, hingeAtStart: boolean) =>
    leafSwing(frame, start, end, hingeAtStart, door.swing !== 'out', thickness);
  if (door.double) {
    const middle = (from + to) / 2;
    return [leaf(from, middle, true), leaf(middle, to, false)];
  }
  const leftIsStart = frame.inward.y > 0 || frame.inward.x < 0;
  return [leaf(from, to, leftIsStart === (door.hinge !== 'right'))];
}

function leafSwing(
  frame: WallFrame,
  from: number,
  to: number,
  hingeAtStart: boolean,
  inward: boolean,
  thickness: number,
): DoorSwing {
  const baseDepth = inward ? 0 : -thickness;
  const hingeAlong = hingeAtStart ? from : to;
  return {
    hinge: pointOnWall(frame, hingeAlong, baseDepth),
    closed: pointOnWall(frame, hingeAtStart ? to : from, baseDepth),
    open: pointOnWall(frame, hingeAlong, baseDepth + (inward ? 1 : -1) * (to - from)),
  };
}

/** Point of the swing arc at `angle` (0 = closed, PI/2 = open). */
export function swingPoint(swing: DoorSwing, angle: number): Point {
  const { hinge, closed, open } = swing;
  return {
    x: hinge.x + (closed.x - hinge.x) * Math.cos(angle) + (open.x - hinge.x) * Math.sin(angle),
    y: hinge.y + (closed.y - hinge.y) * Math.cos(angle) + (open.y - hinge.y) * Math.sin(angle),
  };
}

export const leafWidth = (swing: DoorSwing): number =>
  Math.hypot(swing.closed.x - swing.hinge.x, swing.closed.y - swing.hinge.y);

/** Square containing the quarter disc swept by the leaf. */
export function swingSquare(swing: DoorSwing): Rect {
  return rectFromPoints(swing.hinge, {
    x: swing.closed.x + swing.open.x - swing.hinge.x,
    y: swing.closed.y + swing.open.y - swing.hinge.y,
  });
}
