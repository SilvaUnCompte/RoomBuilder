import type { Project } from '../model/types';
import {
  WALL_SIDES,
  closestPointOnPolygon,
  furniturePolygon,
  isInsidePolygon,
  rectContains,
  rectPolygon,
  roomInnerRect,
  wallFrame,
  type Point,
} from './geometry';
import { wallSliceRect } from './openings';
import { solidSpans } from './walls';

/** Radius (cm) of the disc a person takes up on the floor. */
export const BODY_RADIUS = 20;
/** Furniture up to this height (cm) can be stepped over. */
const MAX_STEP_OVER_HEIGHT = 30;
/** A disc can touch several obstacles at once: pushing it out of one may push it into another. */
const PUSH_ITERATIONS = 4;
const CONTACT_TOLERANCE = 0.01;
/** Spacing (cm) of the spots tried when looking for a free place to stand. */
const SPOT_STEP = 10;

/** Footprints a person cannot walk through. Doors and wall-less openings are passages, windows are not. */
export function walkObstacles(project: Project): Point[][] {
  const walls = project.rooms.flatMap((room) =>
    WALL_SIDES.flatMap((side) =>
      solidSpans(project, room, side, (opening) => opening.type !== 'window').map(([from, to]) =>
        rectPolygon(wallSliceRect(wallFrame(room, side), from, to, project.wallThickness)),
      ),
    ),
  );
  const furniture = project.furniture.filter((f) => f.height > MAX_STEP_OVER_HEIGHT).map(furniturePolygon);
  return [...walls, ...furniture];
}

const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

export const canStand = (p: Point, obstacles: Point[][]): boolean =>
  obstacles.every(
    (obstacle) =>
      !isInsidePolygon(p, obstacle) &&
      distance(p, closestPointOnPolygon(p, obstacle)) >= BODY_RADIUS - CONTACT_TOLERANCE,
  );

/** Moves a person, sliding along obstacles. The step must be shorter than `BODY_RADIUS`. */
export function walk(from: Point, step: Point, obstacles: Point[][]): Point {
  let position = { x: from.x + step.x, y: from.y + step.y };
  for (let i = 0; i < PUSH_ITERATIONS; i++) {
    for (const obstacle of obstacles) {
      const contact = closestPointOnPolygon(position, obstacle);
      const gap = distance(position, contact);
      if (gap === 0 || gap >= BODY_RADIUS) continue;
      const push = BODY_RADIUS / gap;
      position = {
        x: contact.x + (position.x - contact.x) * push,
        y: contact.y + (position.y - contact.y) * push,
      };
    }
  }
  return canStand(position, obstacles) ? position : from;
}

/** Closest place to `target` where a person fits inside a room. */
export function nearestSpot(project: Project, obstacles: Point[][], target: Point): Point | undefined {
  let best: Point | undefined;
  let bestDistance = Infinity;
  const consider = (spot: Point) => {
    const d = distance(spot, target);
    if (d >= bestDistance || !canStand(spot, obstacles)) return;
    best = spot;
    bestDistance = d;
  };
  for (const rect of project.rooms.map(roomInnerRect)) {
    const { minX, minY, maxX, maxY } = rect;
    if (rectContains(rect, target)) consider(target);
    for (let x = minX + BODY_RADIUS; x <= maxX - BODY_RADIUS; x += SPOT_STEP) {
      for (let y = minY + BODY_RADIUS; y <= maxY - BODY_RADIUS; y += SPOT_STEP) consider({ x, y });
    }
  }
  return best;
}
