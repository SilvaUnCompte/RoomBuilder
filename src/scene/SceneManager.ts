import {
  AmbientLight,
  Box3,
  Color,
  DirectionalLight,
  GridHelper,
  OrthographicCamera,
  Group,
  Object3D,
  Plane,
  Raycaster,
  Scene,
  Timer,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import type { Target, ViewMode } from '../model/EditorState';
import type { Project } from '../model/types';
import type { Palette } from '../utils/colors';
import type { Point } from '../utils/geometry';
import { CameraRig, type Insets } from './CameraRig';
import { buildFurniture } from './FurnitureBuilder';
import { paintLabels } from './labelPainter';
import { applyHighlights, pickableData } from './pickable';
import { buildFocusOutline, buildRoom } from './RoomBuilder';
import { clearGroup } from './three-utils';

const GRID_SIZE = 5000;
const EXPORT_PX_PER_CM = 2;
const EXPORT_MAX_PX = 4096;
const EXPORT_MARGIN = 80;
const FLOOR_PLANE = new Plane(new Vector3(0, 1, 0), 0);

export interface Pick {
  target: Target;
  point: Point;
}
const GRID_CELL = 100;

/** Owns the Three.js renderer, the scene graph and the render loop (rendering only when needed). */
export class SceneManager {
  readonly rig: CameraRig;
  private readonly renderer: WebGLRenderer;
  private readonly labelRenderer = new CSS2DRenderer();
  private readonly scene = new Scene();
  private readonly roomsGroup = new Group();
  private readonly furnitureGroup = new Group();
  private readonly overlayGroup = new Group();
  private readonly grid = new GridHelper(GRID_SIZE, GRID_SIZE / GRID_CELL, '#cfd3db', '#d9dce3');
  private readonly raycaster = new Raycaster();
  private readonly timer = new Timer();
  private needsRender = true;
  private readonly container: HTMLElement;
  /** Screen area hidden by the UI panels, avoided when framing. */
  insets: Insets = { left: 0, right: 0, top: 0, bottom: 0 };

  constructor(container: HTMLElement) {
    this.container = container;
    this.renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(window.devicePixelRatio);
    container.append(this.renderer.domElement);
    this.labelRenderer.domElement.className = 'label-layer';
    container.append(this.labelRenderer.domElement);

    this.rig = new CameraRig(this.renderer.domElement);
    this.scene.add(new AmbientLight('#ffffff', 1.6));
    const sun = new DirectionalLight('#ffffff', 1.6);
    sun.position.set(-800, 2000, -500);
    this.scene.add(sun);
    this.grid.position.y = -1;
    this.scene.add(this.grid, this.roomsGroup, this.furnitureGroup, this.overlayGroup);

    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
    this.loop();
  }

  get canvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  attach(object: Object3D): void {
    this.scene.add(object);
    this.requestRender();
  }

  requestRender(): void {
    this.needsRender = true;
  }

  /** `indoor` builds full-height rooms, to be seen from inside. */
  rebuild(project: Project, focusedRoomId: string | undefined, palette: Palette, indoor: boolean): void {
    clearGroup(this.roomsGroup);
    clearGroup(this.furnitureGroup);
    clearGroup(this.overlayGroup);
    this.scene.background = new Color(palette.background);
    this.grid.visible = palette.showGrid;
    for (const room of project.rooms) this.roomsGroup.add(buildRoom(room, project, palette, indoor));
    for (const item of project.furniture) this.furnitureGroup.add(buildFurniture(item, palette));
    const focused = project.rooms.find((r) => r.id === focusedRoomId);
    if (focused && !indoor) this.overlayGroup.add(buildFocusOutline(focused, project.wallThickness));
    this.rig.walker.setProject(project);
    this.requestRender();
  }

  highlight(lookedAt: (Target | undefined)[], selected?: Target): void {
    applyHighlights(this.scene, lookedAt, selected);
    this.requestRender();
  }

  setView(view: ViewMode): void {
    this.rig.setView(view);
    // Labels are not hidden by walls: from inside, those of the whole flat would pile up.
    this.labelRenderer.domElement.hidden = view === 'pov';
    this.requestRender();
  }

  /** Closest pickable target under the pointer (limited to the given kinds) and the hit point in plan. */
  pick(clientX: number, clientY: number, kinds: readonly Target['kind'][]): Pick | undefined {
    this.aim(clientX, clientY);
    const candidates: Object3D[] = [];
    this.scene.traverse((object) => {
      const data = pickableData(object);
      if (data && kinds.includes(data.target.kind)) candidates.push(object);
    });
    const hit = this.raycaster.intersectObjects(candidates, false)[0];
    const data = hit && pickableData(hit.object);
    return data ? { target: data.target, point: { x: hit.point.x, y: hit.point.z } } : undefined;
  }

  /** Plan point at the center of the view. */
  viewCenter(): Point {
    const target = this.rig.target();
    return { x: Math.round(target.x), y: Math.round(target.z) };
  }

  /** Plan point of the floor under the pointer. */
  floorPoint(clientX: number, clientY: number): Point | undefined {
    this.aim(clientX, clientY);
    const hit = this.raycaster.ray.intersectPlane(FLOOR_PLANE, new Vector3());
    return hit ? { x: hit.x, y: hit.z } : undefined;
  }

  private aim(clientX: number, clientY: number): void {
    // Meshes rebuilt since the last frame have stale world matrices.
    this.scene.updateMatrixWorld();
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.rig.camera);
  }

  /** Frames everything (or the given box) in the current view. */
  fit(box?: Box3, animate = true): void {
    const target = box ?? new Box3().setFromObject(this.roomsGroup);
    if (target.isEmpty()) target.setFromCenterAndSize(new Vector3(), new Vector3(500, 0, 500));
    this.rig.fit(target, this.insets, animate);
    this.requestRender();
  }

  /** Renders a top view of the whole plan (with its labels) into a new canvas. */
  exportImage(): HTMLCanvasElement {
    const box = new Box3()
      .setFromObject(this.roomsGroup)
      .union(new Box3().setFromObject(this.furnitureGroup));
    box.expandByVector(new Vector3(EXPORT_MARGIN, 0, EXPORT_MARGIN));
    const size = box.getSize(new Vector3());
    const center = box.getCenter(new Vector3());
    const scale = Math.min(EXPORT_PX_PER_CM, EXPORT_MAX_PX / Math.max(size.x, size.z));
    const width = Math.round(size.x * scale);
    const height = Math.round(size.z * scale);

    const camera = new OrthographicCamera(-size.x / 2, size.x / 2, size.z / 2, -size.z / 2, 1, 20000);
    camera.position.set(center.x, 5000, center.z);
    camera.up.set(0, 0, -1);
    camera.lookAt(center.x, 0, center.z);
    camera.updateMatrixWorld();

    const previousSize = this.renderer.getSize(new Vector2());
    const previousRatio = this.renderer.getPixelRatio();
    const previousBackground = this.scene.background;
    const previousGrid = this.grid.visible;
    this.grid.visible = false;
    this.scene.background = new Color('#ffffff');
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.renderer.render(this.scene, camera);

    const output = Object.assign(document.createElement('canvas'), { width, height });
    const ctx = output.getContext('2d')!;
    ctx.drawImage(this.renderer.domElement, 0, 0);
    // Attaches the labels rebuilt since the last frame, so that their CSS style can be read.
    this.labelRenderer.render(this.scene, camera);
    paintLabels(ctx, this.scene, camera);

    this.grid.visible = previousGrid;
    this.scene.background = previousBackground;
    this.renderer.setPixelRatio(previousRatio);
    this.renderer.setSize(previousSize.x, previousSize.y);
    this.requestRender();
    return output;
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.container;
    this.renderer.setSize(width, height);
    this.labelRenderer.setSize(width, height);
    this.rig.resize(width, height);
    this.requestRender();
  }

  private loop = (timestamp?: number): void => {
    requestAnimationFrame(this.loop);
    this.timer.update(timestamp);
    const moved = this.rig.update(this.timer.getDelta());
    if (!moved && !this.needsRender) return;
    this.needsRender = false;
    this.renderer.render(this.scene, this.rig.camera);
    this.labelRenderer.render(this.scene, this.rig.camera);
  };
}
