import type { Target } from '../model/EditorState';
import { clampOpening, findFurniture, findRoom } from '../model/mutations';
import type { Project, WallSide } from '../model/types';
import { sharesWall } from '../utils/walls';
import {
  furnitureRect,
  pointOnWall,
  roomInnerRect,
  wallFrame,
  type Point,
  type Rect,
} from '../utils/geometry';

export interface Dimension {
  id: string;
  from: Point;
  to: Point;
  value: number;
  /** Furniture id of the obstacle at the far end, undefined for a wall. */
  obstacleId?: string;
  /** Mutates the project so this dimension becomes `value` (moves the owner element). Read-only when absent. */
  apply?(project: Project, value: number): void;
}

/** Distance (cm) between an opening's dimension line and its wall's inner face. */
const OPENING_DIMENSION_DEPTH = 20;
/** Overview dimensions: rooms and openings are drawn outside the walls, furniture sizes inside the footprint. */
const OVERVIEW_ROOM_OFFSET = 40;
const OVERVIEW_OPENING_OFFSET = 18;
const OVERVIEW_FURNITURE_INSET = 10;

type Direction = { axis: 'x' | 'y'; sign: 1 | -1; id: string };
const DIRECTIONS: Direction[] = [
  { axis: 'x', sign: 1, id: 'east' },
  { axis: 'x', sign: -1, id: 'west' },
  { axis: 'y', sign: 1, id: 'south' },
  { axis: 'y', sign: -1, id: 'north' },
];

/** Read-only overview: room sizes, opening positions and furniture sizes. */
export function overviewDimensions(project: Project): Dimension[] {
  const t = project.wallThickness;
  const dimensions: Dimension[] = [];
  for (const room of project.rooms) {
    // Draw room sizes on walls that are not shared, so they do not land inside the neighbour.
    const free = (side: WallSide, fallback: WallSide) =>
      project.rooms.some((other) => sharesWall(room, other, side, t)) ? fallback : side;
    for (const side of [free('N', 'S'), free('W', 'E')]) {
      const frame = wallFrame(room, side);
      dimensions.push({
        id: `overview:${room.id}:${side}`,
        from: pointOnWall(frame, 0, -(t + OVERVIEW_ROOM_OFFSET)),
        to: pointOnWall(frame, frame.length, -(t + OVERVIEW_ROOM_OFFSET)),
        value: frame.length,
      });
    }
    for (const opening of room.openings) {
      const frame = wallFrame(room, opening.wall);
      dimensions.push({
        id: `overview:${opening.id}`,
        from: pointOnWall(frame, 0, -(t + OVERVIEW_OPENING_OFFSET)),
        to: pointOnWall(frame, opening.offset, -(t + OVERVIEW_OPENING_OFFSET)),
        value: opening.offset,
      });
    }
  }
  for (const item of project.furniture) {
    const r = furnitureRect(item);
    const inset = OVERVIEW_FURNITURE_INSET;
    dimensions.push(
      {
        id: `overview:${item.id}:w`,
        from: { x: r.minX, y: r.minY + inset },
        to: { x: r.maxX, y: r.minY + inset },
        value: r.maxX - r.minX,
      },
      {
        id: `overview:${item.id}:l`,
        from: { x: r.minX + inset, y: r.minY },
        to: { x: r.minX + inset, y: r.maxY },
        value: r.maxY - r.minY,
      },
    );
  }
  return dimensions;
}

export function computeDimensions(project: Project, target: Target | undefined): Dimension[] {
  if (target?.kind === 'furniture') return furnitureDimensions(project, target.furnitureId);
  if (target?.kind === 'opening') return openingDimensions(project, target.roomId, target.openingId);
  return [];
}

/** Gap from `rect` to the nearest obstacle (wall face or furniture) in each of the 4 directions. */
export function furnitureDimensions(project: Project, furnitureId: string): Dimension[] {
  const item = findFurniture(project, furnitureId);
  if (!item) return [];
  const rect = furnitureRect(item);
  const center = { x: item.x, y: item.y };
  const room = project.rooms.map(roomInnerRect).find((r) => contains(r, center));
  const others = project.furniture
    .filter((f) => f.id !== furnitureId)
    .map((f) => ({ id: f.id, rect: furnitureRect(f) }));

  const dimensions: Dimension[] = [];
  for (const direction of DIRECTIONS) {
    const gap = nearestGap(rect, direction, room, others);
    if (!gap) continue;
    const { distance, cross, obstacleId } = gap;
    const edge = edgeOf(rect, direction);
    const from = direction.axis === 'x' ? { x: edge, y: cross } : { x: cross, y: edge };
    const to =
      direction.axis === 'x'
        ? { x: edge + direction.sign * distance, y: cross }
        : { x: cross, y: edge + direction.sign * distance };
    dimensions.push({
      id: `${furnitureId}:${direction.id}`,
      from,
      to,
      value: distance,
      obstacleId,
      apply(target, value) {
        const f = findFurniture(target, furnitureId);
        if (f) f[direction.axis] += direction.sign * (distance - value);
      },
    });
  }
  return dimensions;
}

const flip = (d: Direction): Direction => ({ ...d, sign: d.sign > 0 ? -1 : 1 });

const contains = (r: Rect, p: Point) => p.x >= r.minX && p.x <= r.maxX && p.y >= r.minY && p.y <= r.maxY;

function edgeOf(rect: Rect, d: Direction): number {
  if (d.axis === 'x') return d.sign > 0 ? rect.maxX : rect.minX;
  return d.sign > 0 ? rect.maxY : rect.minY;
}

/** Nearest obstacle in a direction, with the cross-axis coordinate where to draw the dimension. */
function nearestGap(rect: Rect, d: Direction, room: Rect | undefined, others: { id: string; rect: Rect }[]) {
  const [crossMin, crossMax] = d.axis === 'x' ? [rect.minY, rect.maxY] : [rect.minX, rect.maxX];
  const edge = edgeOf(rect, d);
  let best: { distance: number; cross: number; obstacleId?: string } | undefined;
  const consider = (face: number, overlapMin: number, overlapMax: number, obstacleId?: string) => {
    const distance = (face - edge) * d.sign;
    if (distance < 0 || (best && distance >= best.distance)) return;
    best = { distance, cross: (overlapMin + overlapMax) / 2, obstacleId };
  };

  if (room) consider(edgeOf(room, d), crossMin, crossMax);
  for (const { id, rect: other } of others) {
    const [otherMin, otherMax] = d.axis === 'x' ? [other.minY, other.maxY] : [other.minX, other.maxX];
    const overlapMin = Math.max(crossMin, otherMin);
    const overlapMax = Math.min(crossMax, otherMax);
    if (overlapMin >= overlapMax) continue;
    consider(edgeOf(other, flip(d)), overlapMin, overlapMax, id);
  }
  return best;
}

/** Distances from an opening to the wall ends or to its neighbour openings on the same wall. */
function openingDimensions(project: Project, roomId: string, openingId: string): Dimension[] {
  const room = findRoom(project, roomId);
  const opening = room?.openings.find((o) => o.id === openingId);
  if (!room || !opening) return [];
  const frame = wallFrame(room, opening.wall);
  const start = opening.offset;
  const end = opening.offset + opening.width;
  const siblings = room.openings.filter((o) => o.wall === opening.wall && o.id !== openingId);
  const before = Math.max(0, ...siblings.map((o) => o.offset + o.width).filter((e) => e <= start));
  const after = Math.min(frame.length, ...siblings.map((o) => o.offset).filter((s) => s >= end));

  const line = (from: number, to: number) => ({
    from: pointOnWall(frame, from, OPENING_DIMENSION_DEPTH),
    to: pointOnWall(frame, to, OPENING_DIMENSION_DEPTH),
  });
  const edit = (target: Project, recipe: (offset: number, width: number) => number) => {
    const r = findRoom(target, roomId);
    const o = r?.openings.find((x) => x.id === openingId);
    if (!r || !o) return;
    o.offset = recipe(o.offset, o.width);
    clampOpening(r, o);
  };

  return [
    {
      id: `${openingId}:before`,
      ...line(before, start),
      value: start - before,
      apply: (p, v) => edit(p, () => before + v),
    },
    {
      id: `${openingId}:after`,
      ...line(end, after),
      value: after - end,
      apply: (p, v) => edit(p, (_, w) => after - v - w),
    },
  ];
}
