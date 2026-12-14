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

/** Overlapping part of two rects, or undefined when they only touch or are apart. */
export function intersectRects(a: Rect, b: Rect): Rect | undefined {
  const r = {
    minX: Math.max(a.minX, b.minX),
    minY: Math.max(a.minY, b.minY),
    maxX: Math.min(a.maxX, b.maxX),
    maxY: Math.min(a.maxY, b.maxY),
  };
  return r.minX < r.maxX && r.minY < r.maxY ? r : undefined;
}

export const rectArea = (r: Rect): number => (r.maxX - r.minX) * (r.maxY - r.minY);

/** Parts of `a` not covered by `b` (at most 4 rects). */
export function subtractRect(a: Rect, b: Rect): Rect[] {
  const overlap = intersectRects(a, b);
  if (!overlap) return [a];
  const parts: Rect[] = [
    { ...a, maxY: overlap.minY },
    { ...a, minY: overlap.maxY },
    { minX: a.minX, maxX: overlap.minX, minY: overlap.minY, maxY: overlap.maxY },
    { minX: overlap.maxX, maxX: a.maxX, minY: overlap.minY, maxY: overlap.maxY },
  ];
  return parts.filter((r) => r.minX < r.maxX && r.minY < r.maxY);
}

/** Parts of `rect` that lie outside every rect of `cover`. */
export function uncoveredParts(rect: Rect, cover: Rect[]): Rect[] {
  return cover.reduce<Rect[]>((parts, c) => parts.flatMap((p) => subtractRect(p, c)), [rect]);
}

export function distanceToRect(p: Point, r: Rect): number {
  const dx = Math.max(r.minX - p.x, 0, p.x - r.maxX);
  const dy = Math.max(r.minY - p.y, 0, p.y - r.maxY);
  return Math.hypot(dx, dy);
}

export function rectFromPoints(a: Point, b: Point): Rect {
  return {
    minX: Math.min(a.x, b.x),
    minY: Math.min(a.y, b.y),
    maxX: Math.max(a.x, b.x),
    maxY: Math.max(a.y, b.y),
  };
}
