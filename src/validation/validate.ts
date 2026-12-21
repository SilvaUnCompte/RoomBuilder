import { furnitureDimensions } from '../dimensions/compute';
import type { Target } from '../model/EditorState';
import type { Furniture, Project, Room } from '../model/types';
import {
  clipPolygon,
  distanceToPolygon,
  furniturePolygon,
  furnitureRect,
  overlapArea,
  polygonArea,
  pointOnWall,
  rectFromPoints,
  rectPolygon,
  roomInnerRect,
  unionRects,
  wallFrame,
  type Point,
  type Rect,
} from '../utils/geometry';
import { doorSwings, leafWidth, openingSpan, swingSquare, wallSliceRect } from '../utils/openings';

export type Severity = 'error' | 'warning';

export interface Issue {
  id: string;
  severity: Severity;
  message: string;
  targets: Target[];
  /** Plan area to frame when the issue is clicked. */
  area: Rect;
}

/** Overlaps smaller than this (cm²) are rounding noise. */
const AREA_TOLERANCE = 1;
/** Depth (cm) in front of a window where a tall piece of furniture blocks it. */
const WINDOW_ZONE_DEPTH = 40;
/** A passage narrower than this (cm) is reported. */
const MIN_PASSAGE = 70;
/** Below this gap (cm), furniture is considered placed against the obstacle on purpose. */
const PASSAGE_IGNORE_BELOW = 30;

const furnitureTarget = (f: Furniture): Target => ({ kind: 'furniture', furnitureId: f.id });

export function validate(project: Project): Issue[] {
  return [
    ...furnitureOverlaps(project),
    ...furnitureOutsideRooms(project),
    ...openingIssues(project),
    ...narrowPassages(project),
  ];
}

function furnitureOverlaps(project: Project): Issue[] {
  const issues: Issue[] = [];
  const items = project.furniture;
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (overlapArea(furniturePolygon(items[i]), furniturePolygon(items[j])) < AREA_TOLERANCE) continue;
      const [a, b] = [furnitureRect(items[i]), furnitureRect(items[j])];
      issues.push({
        id: `overlap:${items[i].id}:${items[j].id}`,
        severity: 'error',
        message: `${items[i].name} and ${items[j].name} overlap`,
        targets: [furnitureTarget(items[i]), furnitureTarget(items[j])],
        area: unionRects([a, b])!,
      });
    }
  }
  return issues;
}

/** Floor area where furniture may stand: rooms plus the gaps of wall-less openings. */
function walkableArea(project: Project): Rect[] {
  const areas = project.rooms.map(roomInnerRect);
  for (const room of project.rooms) {
    for (const opening of room.openings.filter((o) => o.type === 'opening')) {
      const frame = wallFrame(room, opening.wall);
      const [from, to] = openingSpan(opening, frame);
      areas.push(wallSliceRect(frame, from, to, project.wallThickness));
    }
  }
  return areas;
}

function furnitureOutsideRooms(project: Project): Issue[] {
  const walkable = walkableArea(project).map(rectPolygon);
  return project.furniture.flatMap((item) => {
    const footprint = furniturePolygon(item);
    // Walkable rects do not overlap each other, so their shares of the footprint add up.
    const inside = walkable.reduce((sum, area) => sum + overlapArea(footprint, area), 0);
    const outside = polygonArea(footprint) - inside;
    if (outside < AREA_TOLERANCE) return [];
    return [
      {
        id: `outside:${item.id}`,
        severity: 'error' as const,
        message: `${item.name} is inside a wall or outside the rooms`,
        targets: [furnitureTarget(item)],
        area: furnitureRect(item),
      },
    ];
  });
}

function openingIssues(project: Project): Issue[] {
  const issues: Issue[] = [];
  for (const room of project.rooms) {
    for (const opening of room.openings) {
      const frame = wallFrame(room, opening.wall);
      const [from, to] = openingSpan(opening, frame);
      const openingTarget: Target = { kind: 'opening', roomId: room.id, openingId: opening.id };
      const openingRect = wallSliceRect(frame, from, to, project.wallThickness);

      for (const other of room.openings) {
        if (other.id <= opening.id || other.wall !== opening.wall) continue;
        const [otherFrom, otherTo] = openingSpan(other, frame);
        if (otherFrom >= to || from >= otherTo) continue;
        issues.push({
          id: `openings:${opening.id}:${other.id}`,
          severity: 'error',
          message: `Two openings overlap (${room.name})`,
          targets: [openingTarget, { kind: 'opening', roomId: room.id, openingId: other.id }],
          area: wallSliceRect(frame, Math.min(from, otherFrom), Math.max(to, otherTo), project.wallThickness),
        });
      }

      if (opening.type === 'door') issues.push(...doorBlockers(project, room, opening.id));
      if (opening.type === 'window') {
        const zone = rectPolygon(
          rectFromPoints(pointOnWall(frame, from), pointOnWall(frame, to, WINDOW_ZONE_DEPTH)),
        );
        for (const item of project.furniture) {
          if (item.height <= (opening.sillHeight ?? 0)) continue;
          if (overlapArea(furniturePolygon(item), zone) < AREA_TOLERANCE) continue;
          issues.push({
            id: `window:${opening.id}:${item.id}`,
            severity: 'warning',
            message: `${item.name} (${item.height} cm) is taller than a window sill (${opening.sillHeight} cm, ${room.name})`,
            targets: [furnitureTarget(item), openingTarget],
            area: unionRects([furnitureRect(item), openingRect])!,
          });
        }
      }
    }
  }
  return issues;
}

function doorBlockers(project: Project, room: Room, doorId: string): Issue[] {
  const door = room.openings.find((o) => o.id === doorId)!;
  const frame = wallFrame(room, door.wall);
  const swings = doorSwings(door, frame, project.wallThickness);
  const swept = unionRects(swings.map(swingSquare))!;
  // The swept quarter disc is the part of the square closer to the hinge than the leaf width.
  const blocks = (footprint: Point[]) =>
    swings.some((swing) => {
      const clipped = clipPolygon(footprint, rectPolygon(swingSquare(swing)));
      if (polygonArea(clipped) < AREA_TOLERANCE) return false;
      return distanceToPolygon(swing.hinge, clipped) < leafWidth(swing);
    });
  return project.furniture.flatMap((item) => {
    if (!blocks(furniturePolygon(item))) return [];
    return [
      {
        id: `door:${door.id}:${item.id}`,
        severity: 'error' as const,
        message: `${item.name} blocks a door swing (${room.name})`,
        targets: [furnitureTarget(item), { kind: 'opening' as const, roomId: room.id, openingId: door.id }],
        area: unionRects([furnitureRect(item), swept])!,
      },
    ];
  });
}

function narrowPassages(project: Project): Issue[] {
  const issues = new Map<string, Issue>();
  for (const item of project.furniture) {
    for (const dimension of furnitureDimensions(project, item.id)) {
      if (dimension.value < PASSAGE_IGNORE_BELOW || dimension.value >= MIN_PASSAGE) continue;
      const other = project.furniture.find((f) => f.id === dimension.obstacleId);
      // A passage between two pieces is found from both sides: keep one.
      const key = other ? `passage:${[item.id, other.id].sort().join(':')}` : `passage:${dimension.id}`;
      if (issues.has(key)) continue;
      const between = rectFromPoints(dimension.from, dimension.to);
      issues.set(key, {
        id: key,
        severity: 'warning',
        message: `Narrow passage (${Math.round(dimension.value)} cm) between ${item.name} and ${other ? other.name : 'the wall'}`,
        targets: other ? [furnitureTarget(item), furnitureTarget(other)] : [furnitureTarget(item)],
        area: unionRects([furnitureRect(item), between, ...(other ? [furnitureRect(other)] : [])])!,
      });
    }
  }
  return [...issues.values()];
}
