import {
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
} from 'three';
import type { Opening, Project, Room, WallSide } from '../model/types';
import { COLORS, type Palette } from '../utils/colors';
import {
  WALL_SIDES,
  expandRect,
  rectCenter,
  roomInnerRect,
  wallFrame,
  pointOnWall,
  rectFromPoints,
  type Point,
  type Rect,
} from '../utils/geometry';
import { doorSwings, type DoorSwing, openingSpan, swingPoint, wallSliceRect } from '../utils/openings';
import { solidSpans, wallHoles } from '../utils/walls';
import { pickableMesh } from './pickable';
import { boxFromRect, edges, hatchTexture, label, lambert, polyline, toWorld } from './three-utils';

/** Height (cm) of outdoor walls: drawn as ground markings, not as standing walls. */
const OUTDOOR_WALL_HEIGHT = 2;

/** Seen from above, walls are cut at a third of the room height (plan convention, keeps openings visible). */
function wallHeight(room: Room, fullHeight: boolean): number {
  if (room.outdoor) return OUTDOOR_WALL_HEIGHT;
  return fullHeight ? room.height : room.height / 3;
}

/** [bottom, top] of the hole an opening makes in a full-height wall. */
function openingHeights(opening: Opening): [number, number] {
  const bottom = opening.type === 'window' ? (opening.sillHeight ?? 0) : 0;
  return [bottom, bottom + opening.height];
}

const FLOOR_LINE_HEIGHT = 0.5;
const ARC_SEGMENTS = 24;
const FOCUS_BAND_WIDTH = 6;
/** Size (cm) of one hatching tile on outdoor floors. */
const HATCH_TILE = 25;
/** How far an outlet sticks out of the wall face. */
const OUTLET_DEPTH = 4;

/**
 * Builds the meshes of one room: floor, walls cut around openings, opening markers and door swings.
 * Walls shared with a neighbour are also cut around the neighbour's openings.
 * `fullHeight` builds the room as seen from inside: whole walls, with sills and lintels, and a ceiling.
 */
export function buildRoom(room: Room, project: Project, palette: Palette, fullHeight: boolean): Group {
  const group = new Group();
  group.add(buildFloor(room, palette));
  if (fullHeight && !room.outdoor) group.add(buildCeiling(room, palette));
  for (const side of WALL_SIDES) buildWall(room, side, project, palette, fullHeight, group);
  for (const opening of room.openings) {
    buildOpening(room, opening, project.wallThickness, palette, fullHeight, group);
  }
  return group;
}

/** Blue band drawn around the room being edited. */
export function buildFocusOutline(room: Room, wallThickness: number): Mesh {
  const outer = expandRect(roomInnerRect(room), wallThickness + FOCUS_BAND_WIDTH);
  const inner = expandRect(roomInnerRect(room), wallThickness);
  const shape = rectShape(outer);
  shape.holes.push(rectShape(inner));
  const mesh = new Mesh(
    new ShapeGeometry(shape),
    new MeshBasicMaterial({ color: COLORS.hover, side: DoubleSide }),
  );
  mesh.rotation.x = Math.PI / 2;
  mesh.position.y = wallHeight(room, false) + 1;
  return mesh;
}

function rectShape(r: Rect): Shape {
  const shape = new Shape();
  shape.moveTo(r.minX, r.minY);
  shape.lineTo(r.maxX, r.minY);
  shape.lineTo(r.maxX, r.maxY);
  shape.lineTo(r.minX, r.maxY);
  shape.closePath();
  return shape;
}

function buildFloor(room: Room, palette: Palette): Group {
  const group = new Group();
  const material = lambert(room.outdoor ? palette.outdoorFloor : palette.floor);
  const geometry = new PlaneGeometry(room.width, room.length);
  if (room.outdoor && palette.outdoorHatch) {
    material.map = hatchTexture(palette.outdoorHatch);
    // UVs in tiles so the shared texture repeats at a constant scale.
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (uv.getX(i) * room.width) / HATCH_TILE, (uv.getY(i) * room.length) / HATCH_TILE);
    }
  }
  const floor = new Mesh(geometry, material);
  floor.rotation.x = -Math.PI / 2;
  floor.position.copy(toWorld(rectCenter(roomInnerRect(room))));
  group.add(pickableMesh(floor, { kind: 'room', roomId: room.id }));

  const name = label(room.name, 'room-label');
  name.position.copy(floor.position);
  group.add(name);
  return group;
}

function buildCeiling(room: Room, palette: Palette): Mesh {
  const ceiling = new Mesh(
    new PlaneGeometry(room.width, room.length),
    new MeshBasicMaterial({ color: palette.ceiling }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.copy(toWorld(rectCenter(roomInnerRect(room)), room.height));
  return ceiling;
}

function buildWall(
  room: Room,
  side: WallSide,
  project: Project,
  palette: Palette,
  fullHeight: boolean,
  group: Group,
): void {
  const frame = wallFrame(room, side);
  const addBlock = (from: number, to: number, bottom: number, top: number) => {
    if (top <= bottom) return;
    const rect = wallSliceRect(frame, from, to, project.wallThickness);
    const mesh = boxFromRect(rect, bottom, top, lambert(palette.wall));
    group.add(pickableMesh(mesh, { kind: 'wall', roomId: room.id, side }));
  };
  const top = wallHeight(room, fullHeight);
  for (const [from, to] of solidSpans(project, room, side)) addBlock(from, to, 0, top);
  if (!fullHeight || room.outdoor) return;
  for (const { from, to, opening } of wallHoles(project, room, side)) {
    const [holeBottom, holeTop] = openingHeights(opening);
    addBlock(from, to, 0, holeBottom);
    addBlock(from, to, holeTop, top);
  }
}

function buildOpening(
  room: Room,
  opening: Opening,
  thickness: number,
  palette: Palette,
  fullHeight: boolean,
  group: Group,
): void {
  const frame = wallFrame(room, opening.wall);
  const [from, to] = openingSpan(opening, frame);
  const target = { kind: 'opening', roomId: room.id, openingId: opening.id } as const;
  if (opening.type === 'outlet') {
    const rect = rectFromPoints(pointOnWall(frame, from), pointOnWall(frame, to, OUTLET_DEPTH));
    const bottom = opening.sillHeight ?? 0;
    const marker = boxFromRect(rect, bottom, bottom + opening.height, lambert(palette.outlet));
    // Drawn over furniture so outlets stay visible on the plan.
    (marker.material as MeshLambertMaterial).depthTest = fullHeight;
    marker.renderOrder = 1;
    group.add(pickableMesh(marker, target));
    return;
  }
  // Windows are glass blocks; doors and wall-less openings are invisible until highlighted.
  const isWindow = opening.type === 'window';
  const material = isWindow ? lambert(palette.window, palette.windowOpacity) : lambert(palette.floor, 0);
  const [bottom, top] = fullHeight ? openingHeights(opening) : [0, wallHeight(room, false)];
  const marker = boxFromRect(wallSliceRect(frame, from, to, thickness), bottom, top, material);
  group.add(pickableMesh(marker, target));
  if (isWindow && palette.windowEdge) group.add(edges(marker, palette.windowEdge));

  if (opening.type === 'door') {
    for (const swing of doorSwings(opening, frame, thickness)) group.add(buildLeafSwing(swing, palette));
  }
}

function buildLeafSwing(swing: DoorSwing, palette: Palette): Group {
  const arc: Point[] = Array.from({ length: ARC_SEGMENTS + 1 }, (_, i) =>
    swingPoint(swing, (i / ARC_SEGMENTS) * (Math.PI / 2)),
  );
  const group = new Group();
  group.add(polyline([swing.hinge, swing.open], FLOOR_LINE_HEIGHT, palette.doorLeaf));
  group.add(polyline(arc, FLOOR_LINE_HEIGHT, palette.doorLeaf));
  return group;
}
