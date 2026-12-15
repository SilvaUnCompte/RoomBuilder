import { BufferGeometry, Group, LineBasicMaterial, LineSegments, Vector3 } from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import type { Dimension } from '../dimensions/compute';
import { COLORS } from '../utils/colors';
import type { Point } from '../utils/geometry';
import { editableLabel } from './editableLabel';
import { clearGroup, toWorld } from './three-utils';

const LINE_HEIGHT = 2;
const TICK_HALF = 6;
/** Drawn after everything else so dimensions stay visible over furniture. */
const RENDER_ORDER = 999;

export interface DimensionCallbacks {
  onActivate(id: string): void;
  onCommit(id: string, value: number): void;
  onCancel(): void;
}

/** Renders dimension lines with clickable / editable labels. Blue by default, red when edited. */
export class DimensionLayer {
  readonly group = new Group();
  private readonly callbacks: DimensionCallbacks;

  constructor(callbacks: DimensionCallbacks) {
    this.callbacks = callbacks;
  }

  /** `editable` is false in the 40° view; read-only dimensions (no `apply`) are never editable. */
  render(dimensions: Dimension[], activeId: string | undefined, editable: boolean): void {
    clearGroup(this.group);
    for (const dimension of dimensions) {
      const active = dimension.id === activeId;
      this.group.add(this.line(dimension, active ? COLORS.selected : COLORS.hover));
      this.group.add(this.label(dimension, active, editable && dimension.apply !== undefined));
    }
  }

  private line(dimension: Dimension, color: string): LineSegments {
    const { from, to } = dimension;
    const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    // Perpendicular unit vector for the end ticks.
    const normal = { x: -(to.y - from.y) / length, y: (to.x - from.x) / length };
    const tick = (p: Point, side: number) =>
      toWorld({ x: p.x + normal.x * TICK_HALF * side, y: p.y + normal.y * TICK_HALF * side }, LINE_HEIGHT);
    const points: Vector3[] = [
      toWorld(from, LINE_HEIGHT),
      toWorld(to, LINE_HEIGHT),
      tick(from, 1),
      tick(from, -1),
      tick(to, 1),
      tick(to, -1),
    ];
    const lines = new LineSegments(
      new BufferGeometry().setFromPoints(points),
      new LineBasicMaterial({ color, depthTest: false }),
    );
    lines.renderOrder = RENDER_ORDER;
    return lines;
  }

  private label(dimension: Dimension, active: boolean, editable: boolean): CSS2DObject {
    const div = editableLabel({
      value: dimension.value,
      unit: ' cm',
      active,
      editable,
      min: 0,
      className: dimension.apply ? undefined : 'overview',
      onActivate: () => this.callbacks.onActivate(dimension.id),
      onCommit: (value) => this.callbacks.onCommit(dimension.id, value),
      onCancel: () => this.callbacks.onCancel(),
    });
    const object = new CSS2DObject(div);
    const middle = { x: (dimension.from.x + dimension.to.x) / 2, y: (dimension.from.y + dimension.to.y) / 2 };
    object.position.copy(toWorld(middle, LINE_HEIGHT));
    return object;
  }
}
