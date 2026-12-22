import type { Furniture, Room, WallSide } from '../model/types';

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export const WALL_SIDES: readonly WallSide[] = ['N', 'E', 'S', 'W'];

export const rectCenter = (r: Rect): Point => ({ x: (r.minX + r.maxX) / 2, y: (r.minY + r.maxY) / 2 });

export function roomInnerRect(room: Room): Rect {
  return { minX: room.x, minY: room.y, maxX: room.x + room.width, maxY: room.y + room.length };
}

export const rectContains = (r: Rect, p: Point): boolean =>
  p.x >= r.minX && p.x <= r.maxX && p.y >= r.minY && p.y <= r.maxY;

export function expandRect(r: Rect, margin: number): Rect {
  return { minX: r.minX - margin, minY: r.minY - margin, maxX: r.maxX + margin, maxY: r.maxY + margin };
}

export function unionRects(rects: Rect[]): Rect | undefined {
  if (rects.length === 0) return undefined;
  return rects.reduce((a, b) => ({
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY),
  }));
}

/** Distance (cm) between a furniture footprint corner and its rotation ring. */
const ROTATION_RING_MARGIN = 25;

export const normalizeAngle = (degrees: number): number => ((degrees % 360) + 360) % 360;

/** Axis-aligned bounding box size of the rotated footprint (exact for quarter turns). */
export function furnitureFootprint(f: Furniture): { width: number; length: number } {
  const angle = (f.rotation * Math.PI) / 180;
  // Rounding removes the float noise of cos(90°) so quarter turns stay exact.
  const cos = Math.abs(Math.round(Math.cos(angle) * 1e9) / 1e9);
  const sin = Math.abs(Math.round(Math.sin(angle) * 1e9) / 1e9);
  return { width: f.width * cos + f.length * sin, length: f.width * sin + f.length * cos };
}

/** Radius of the rotation ring drawn around a piece (independent of its rotation). */
export const rotationRingRadius = (f: Furniture): number =>
  Math.hypot(f.width, f.length) / 2 + ROTATION_RING_MARGIN;

export function furnitureRect(f: Furniture): Rect {
  const { width, length } = furnitureFootprint(f);
  return { minX: f.x - width / 2, minY: f.y - length / 2, maxX: f.x + width / 2, maxY: f.y + length / 2 };
}

/** Corners of the rotated footprint. */
export function furniturePolygon(f: Furniture): Point[] {
  const angle = (f.rotation * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const [hw, hl] = [f.width / 2, f.length / 2];
  return [
    [-hw, -hl],
    [hw, -hl],
    [hw, hl],
    [-hw, hl],
  ].map(([x, y]) => ({ x: f.x + x * cos - y * sin, y: f.y + x * sin + y * cos }));
}

export interface WallFrame {
  /** Inner-face start point. */
  start: Point;
  /** Unit vector along the wall. */
  dir: Point;
  /** Unit vector pointing into the room. */
  inward: Point;
  length: number;
}

export function wallFrame(room: Room, side: WallSide): WallFrame {
  const { x, y, width, length } = room;
  switch (side) {
    case 'N':
      return { start: { x, y }, dir: { x: 1, y: 0 }, inward: { x: 0, y: 1 }, length: width };
    case 'S':
      return { start: { x, y: y + length }, dir: { x: 1, y: 0 }, inward: { x: 0, y: -1 }, length: width };
    case 'W':
      return { start: { x, y }, dir: { x: 0, y: 1 }, inward: { x: 1, y: 0 }, length };
    case 'E':
      return { start: { x: x + width, y }, dir: { x: 0, y: 1 }, inward: { x: -1, y: 0 }, length };
  }
}

/** Point on the wall at distance `along` from its start, shifted by `depth` along the inward normal. */
export function pointOnWall(frame: WallFrame, along: number, depth = 0): Point {
  return {
    x: frame.start.x + frame.dir.x * along + frame.inward.x * depth,
    y: frame.start.y + frame.dir.y * along + frame.inward.y * depth,
  };
}

export const rectArea = (r: Rect): number => (r.maxX - r.minX) * (r.maxY - r.minY);

export const rectPolygon = (r: Rect): Point[] => [
  { x: r.minX, y: r.minY },
  { x: r.maxX, y: r.minY },
  { x: r.maxX, y: r.maxY },
  { x: r.minX, y: r.maxY },
];

/** Positive when b is on one side of the line (o, a), negative on the other. */
const cross = (o: Point, a: Point, b: Point): number => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

const signedArea = (polygon: Point[]): number =>
  polygon.reduce((sum, p, i) => sum + cross({ x: 0, y: 0 }, p, polygon[(i + 1) % polygon.length]), 0) / 2;

export const polygonArea = (polygon: Point[]): number => Math.abs(signedArea(polygon));

/** Part of `subject` inside the convex polygon `clip` (Sutherland-Hodgman). */
export function clipPolygon(subject: Point[], clip: Point[]): Point[] {
  const orientation = Math.sign(signedArea(clip));
  return clip.reduce((input, a, i) => {
    const b = clip[(i + 1) % clip.length];
    const side = (p: Point) => orientation * cross(a, b, p);
    return input.flatMap((p, j) => {
      const q = input[(j + 1) % input.length];
      const [sp, sq] = [side(p), side(q)];
      const kept = sp >= 0 ? [p] : [];
      if (sp >= 0 === sq >= 0) return kept;
      const t = sp / (sp - sq);
      return [...kept, { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }];
    });
  }, subject);
}

/** Area shared by a polygon and a convex polygon. */
export const overlapArea = (a: Point[], convex: Point[]): number => polygonArea(clipPolygon(a, convex));

function closestPointOnSegment(p: Point, a: Point, b: Point): Point {
  const lengthSq = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  const t =
    lengthSq && Math.min(1, Math.max(0, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / lengthSq));
  return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
}

/** Point of the outline of a polygon that is closest to `p`. */
export function closestPointOnPolygon(p: Point, polygon: Point[]): Point {
  const distanceSq = (q: Point) => (p.x - q.x) ** 2 + (p.y - q.y) ** 2;
  return polygon
    .map((a, i) => closestPointOnSegment(p, a, polygon[(i + 1) % polygon.length]))
    .reduce((best, q) => (distanceSq(q) < distanceSq(best) ? q : best));
}

/** Distance from a point outside (or on the edge of) a polygon to that polygon. */
export function distanceToPolygon(p: Point, polygon: Point[]): number {
  const closest = closestPointOnPolygon(p, polygon);
  return Math.hypot(p.x - closest.x, p.y - closest.y);
}

export function isInsidePolygon(p: Point, convex: Point[]): boolean {
  const orientation = Math.sign(signedArea(convex));
  return convex.every((a, i) => orientation * cross(a, convex[(i + 1) % convex.length], p) > 0);
}

export function rectFromPoints(a: Point, b: Point): Rect {
  return {
    minX: Math.min(a.x, b.x),
    minY: Math.min(a.y, b.y),
    maxX: Math.max(a.x, b.x),
    maxY: Math.max(a.y, b.y),
  };
}
