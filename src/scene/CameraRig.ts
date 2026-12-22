import * as THREE from 'three';
import { Box3, OrthographicCamera, PerspectiveCamera, Vector3 } from 'three';
import CameraControls from 'camera-controls';
import type { ViewMode } from '../model/EditorState';
import { Walker } from './Walker';

CameraControls.install({ THREE });

const { ACTION } = CameraControls;
/** Half of the visible height (cm) of the top view at zoom 1. */
const ORTHO_HALF_HEIGHT = 500;
const TOP_CAMERA_HEIGHT = 5000;
const ISO_FOV = 45;
/** The 40° view looks down at 40° from the horizon. */
const ISO_POLAR_ANGLE = THREE.MathUtils.degToRad(90 - 40);
/** Part of the visible height the camera moves per arrow key press. */
const KEY_PAN_RATIO = 0.1;
/** Extra space (px) kept around fitted content. */
const FIT_MARGIN = 24;
/** Mouse wheel zoom speed multiplier (camera-controls default is 1, which feels sluggish). */
const WHEEL_ZOOM_SPEED = 2;
/** Touchpad pinch zoom speed multiplier: pinch sends ctrl+wheel events with tiny deltas. */
const PINCH_ZOOM_SPEED = 15;

/** Screen space (px) covered by the UI on each side of the canvas. */
export interface Insets {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Owns the cameras (orthographic top view, perspective 40° view, first-person view) and their controls. */
export class CameraRig {
  readonly top: OrthographicCamera;
  readonly iso: PerspectiveCamera;
  readonly walker: Walker;
  private readonly topControls: CameraControls;
  private readonly isoControls: CameraControls;
  private viewMode: ViewMode = 'top';
  /** Visible height of the last view from above, restored when leaving the POV view. */
  private lastVisibleHeight = 0;
  private viewport = { width: 1, height: 1 };

  constructor(domElement: HTMLElement) {
    this.top = new OrthographicCamera(-1, 1, 1, -1, 1, TOP_CAMERA_HEIGHT * 2);
    this.iso = new PerspectiveCamera(ISO_FOV, 1, 10, 50000);

    // Registered before the controls so the speed is set before they handle the event.
    domElement.addEventListener('wheel', (event) => {
      // camera-controls always zooms (narrows the FOV) on pinch: replay it as a plain wheel so the 40° view dollies.
      if (event.ctrlKey && this.viewMode === 'iso') {
        event.preventDefault();
        event.stopImmediatePropagation();
        domElement.dispatchEvent(
          new WheelEvent('wheel', {
            clientX: event.clientX,
            clientY: event.clientY,
            deltaMode: event.deltaMode,
            deltaY: (event.deltaY * PINCH_ZOOM_SPEED) / WHEEL_ZOOM_SPEED,
            cancelable: true,
          }),
        );
        return;
      }
      this.controls.dollySpeed = event.ctrlKey ? PINCH_ZOOM_SPEED : WHEEL_ZOOM_SPEED;
    });

    this.topControls = new CameraControls(this.top, domElement);
    this.topControls.mouseButtons = {
      left: ACTION.TRUCK,
      middle: ACTION.NONE,
      right: ACTION.NONE,
      wheel: ACTION.ZOOM,
    };
    this.topControls.minPolarAngle = this.topControls.maxPolarAngle = 0;
    this.topControls.minZoom = 0.05;
    this.topControls.maxZoom = 50;
    this.topControls.dollyToCursor = true;
    this.topControls.setLookAt(0, TOP_CAMERA_HEIGHT, 0, 0, 0, 0);

    this.isoControls = new CameraControls(this.iso, domElement);
    this.isoControls.mouseButtons = {
      left: ACTION.SCREEN_PAN,
      middle: ACTION.ROTATE,
      right: ACTION.ROTATE,
      wheel: ACTION.DOLLY,
    };
    this.isoControls.minPolarAngle = this.isoControls.maxPolarAngle = ISO_POLAR_ANGLE;
    this.isoControls.minDistance = 30;
    this.isoControls.maxDistance = 20000;
    this.isoControls.dollyToCursor = true;
    this.isoControls.rotateTo(0, ISO_POLAR_ANGLE, false);
    this.isoControls.enabled = false;

    this.walker = new Walker(domElement);
  }

  get view(): ViewMode {
    return this.viewMode;
  }

  get camera(): OrthographicCamera | PerspectiveCamera {
    return { top: this.top, iso: this.iso, pov: this.walker.camera }[this.viewMode];
  }

  private get controls(): CameraControls {
    return { top: this.topControls, iso: this.isoControls, pov: this.walker.controls }[this.viewMode];
  }

  /** Switches view while keeping the same target and roughly the same visible area. */
  setView(view: ViewMode): void {
    if (view === this.viewMode) return;
    const target = this.target();
    // The POV target is at eye level: the other views look at the floor.
    if (this.viewMode === 'pov') target.y = 0;
    const halfFov = THREE.MathUtils.degToRad(ISO_FOV / 2);
    const visibleHeight = this.visibleHeight();
    this.lastVisibleHeight = visibleHeight;
    this.walker.stop();
    if (view === 'pov') {
      this.walker.standNear({ x: target.x, y: target.z });
    } else if (view === 'iso') {
      this.isoControls.moveTo(target.x, target.y, target.z, false);
      this.isoControls.dollyTo(visibleHeight / (2 * Math.tan(halfFov)), false);
    } else {
      this.topControls.moveTo(target.x, target.y, target.z, false);
      this.topControls.zoomTo((2 * ORTHO_HALF_HEIGHT) / visibleHeight, false);
    }
    this.controls.enabled = false;
    this.viewMode = view;
    this.controls.enabled = true;
  }

  /** World height (cm) visible at the target in the current view. */
  private visibleHeight(): number {
    if (this.viewMode === 'pov') return this.lastVisibleHeight;
    if (this.viewMode === 'top') return (2 * ORTHO_HALF_HEIGHT) / this.top.zoom;
    return 2 * this.isoControls.distance * Math.tan(THREE.MathUtils.degToRad(ISO_FOV / 2));
  }

  /** Moves the camera parallel to the floor, in screen directions (right, up), by key steps. */
  pan(right: number, up: number): void {
    const step = this.visibleHeight() * KEY_PAN_RATIO;
    void this.controls.truck(right * step, 0, true);
    void this.controls.forward(up * step, true);
  }

  /** Point the camera looks at. */
  target(): Vector3 {
    return this.controls.getTarget(new Vector3());
  }

  /** Enables or disables camera dragging (used while an element is being dragged). */
  setInteractive(enabled: boolean): void {
    this.controls.enabled = enabled;
  }

  resize(width: number, height: number): void {
    this.viewport = { width, height };
    const aspect = width / height;
    Object.assign(this.top, {
      left: -ORTHO_HALF_HEIGHT * aspect,
      right: ORTHO_HALF_HEIGHT * aspect,
      top: ORTHO_HALF_HEIGHT,
      bottom: -ORTHO_HALF_HEIGHT,
    });
    this.top.updateProjectionMatrix();
    for (const camera of [this.iso, this.walker.camera]) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
  }

  /** Returns true when the camera moved and a new frame is needed. */
  update(deltaSeconds: number): boolean {
    if (this.viewMode === 'pov') this.walker.update(deltaSeconds);
    return this.controls.update(deltaSeconds);
  }

  /** Frames the box inside the part of the canvas not covered by the UI. In the POV view, walks up to it. */
  fit(box: Box3, insets: Insets, animate = true): void {
    if (this.viewMode === 'pov') {
      const center = box.getCenter(new Vector3());
      this.walker.standNear({ x: center.x, y: center.z });
      return;
    }
    const size = box.getSize(new Vector3());
    const { width, height } = this.viewport;
    const left = insets.left + FIT_MARGIN;
    const right = insets.right + FIT_MARGIN;
    const top = insets.top + FIT_MARGIN;
    const bottom = insets.bottom + FIT_MARGIN;
    // World units per pixel needed so the box fits in the free area.
    const scale = Math.max(
      size.x / Math.max(1, width - left - right),
      size.z / Math.max(1, height - top - bottom),
    );
    void this.controls.fitToBox(box, animate, {
      paddingLeft: left * scale,
      paddingRight: right * scale,
      paddingTop: top * scale,
      paddingBottom: bottom * scale,
    });
  }
}
