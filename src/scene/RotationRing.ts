import { DoubleSide, Group, LineBasicMaterial, Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import type { Furniture } from '../model/types';
import { COLORS } from '../utils/colors';
import { rotationRingRadius } from '../utils/geometry';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { editableLabel } from './editableLabel';
import { clearGroup, polyline, toWorld } from './three-utils';

/** Drawn above the tallest furniture and dimensions so it stays visible. */
const RING_HEIGHT = 300;
const RING_WIDTH = 6;
const RENDER_ORDER = 1000;

/** Ring around a piece of furniture, with a handle and an editable label showing its current angle. */
export class RotationRing {
  readonly group = new Group();
  private readonly onCommit: (angle: number) => void;
  /** Called when the ring changed on its own (label switched to / from edition). */
  private readonly onRedraw: () => void;
  private item?: Furniture;
  private editing = false;

  constructor(onCommit: (angle: number) => void, onRedraw: () => void) {
    this.onCommit = onCommit;
    this.onRedraw = onRedraw;
  }

  render(item: Furniture | undefined): void {
    if (item?.id !== this.item?.id) this.editing = false;
    this.item = item;
    clearGroup(this.group);
    if (!item) return;
    const radius = rotationRingRadius(item);
    const ring = new Mesh(
      new RingGeometry(radius - RING_WIDTH / 2, radius + RING_WIDTH / 2, 96),
      new MeshBasicMaterial({ color: COLORS.hover, side: DoubleSide, depthTest: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(toWorld(item, RING_HEIGHT));

    const angle = (item.rotation * Math.PI) / 180;
    const handleEnd = { x: item.x + Math.cos(angle) * radius, y: item.y + Math.sin(angle) * radius };
    const handle = polyline([item, handleEnd], RING_HEIGHT, COLORS.hover);
    (handle.material as LineBasicMaterial).depthTest = false;

    const value = new CSS2DObject(
      editableLabel({
        value: item.rotation,
        unit: '°',
        active: this.editing,
        editable: true,
        onActivate: () => this.setEditing(true),
        onCommit: (angle) => {
          this.editing = false;
          this.onCommit(angle);
        },
        onCancel: () => this.setEditing(false),
      }),
    );
    value.position.copy(toWorld(handleEnd, RING_HEIGHT));

    for (const object of [ring, handle, value]) object.renderOrder = RENDER_ORDER;
    this.group.add(ring, handle, value);
  }

  private setEditing(editing: boolean): void {
    if (editing === this.editing) return;
    this.editing = editing;
    this.render(this.item);
    this.onRedraw();
  }
}
