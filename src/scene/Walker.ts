import { MathUtils, PerspectiveCamera, Vector2 } from 'three';
import CameraControls from 'camera-controls';
import type { Project } from '../model/types';
import { rectCenter, rectContains, roomInnerRect, type Point } from '../utils/geometry';
import { canStand, nearestSpot, walk, walkObstacles } from '../utils/walking';

const { ACTION } = CameraControls;
const FOV = 70;
/** Eyes are this far (cm) below the top of the head. */
const EYE_OFFSET = 20;
/** cm per second. */
const WALK_SPEED = 140;
/** Longest simulated frame (s): keeps steps shorter than the body radius when the browser lags. */
const MAX_FRAME = 0.1;
/** Mouse look speed; negative so that dragging pulls the view along. */
const LOOK_SPEED = -0.4;
const MAX_TILT = MathUtils.degToRad(70);
const LEVEL = Math.PI / 2;
/** Looking down at a piece of furniture nearby. */
const FURNITURE_TILT = MathUtils.degToRad(25);

/** First-person camera: walks around the plan with the arrow keys, stopped by walls and furniture. */
export class Walker {
  readonly camera = new PerspectiveCamera(FOV, 1, 5, 20000);
  readonly controls: CameraControls;
  private project?: Project;
  private obstacles: Point[][] = [];
  private position: Point = { x: 0, y: 0 };
  private eyeHeight = 0;
  /** Directions of the arrow keys held down, relative to the gaze: x to the right, y backwards. */
  private readonly held = new Set<Point>();

  constructor(domElement: HTMLElement) {
    this.controls = new CameraControls(this.camera, domElement);
    this.controls.mouseButtons = {
      left: ACTION.ROTATE,
      middle: ACTION.ROTATE,
      right: ACTION.ROTATE,
      wheel: ACTION.NONE,
    };
    this.controls.touches = { one: ACTION.TOUCH_ROTATE, two: ACTION.NONE, three: ACTION.NONE };
    // Orbiting around a target 1 cm away amounts to looking around.
    this.controls.minDistance = this.controls.maxDistance = 1;
    this.controls.minPolarAngle = LEVEL - MAX_TILT;
    this.controls.maxPolarAngle = LEVEL + MAX_TILT;
    this.controls.azimuthRotateSpeed = this.controls.polarRotateSpeed = LOOK_SPEED;
    this.controls.setLookAt(0, 0, 1, 0, 0, 0);
    this.controls.enabled = false;
  }

  setProject(project: Project): void {
    this.project = project;
    this.obstacles = walkObstacles(project);
    // Furniture or a wall may have landed on the person.
    if (this.controls.enabled && !canStand(this.position, this.obstacles)) this.standNear(this.position);
  }

  setPersonHeight(height: number): void {
    this.eyeHeight = height - EYE_OFFSET;
    this.placeCamera();
  }

  /** Stands on the free spot closest to `target`, looking at what takes its place if it is not free itself. */
  standNear(target: Point): void {
    const spot = this.project && nearestSpot(this.project, this.obstacles, target);
    this.position = spot ?? target;
    if (spot && spot !== target) this.lookFrom(spot, target);
    this.placeCamera();
  }

  press(direction: Point): void {
    this.held.add(direction);
  }

  release(direction: Point): void {
    this.held.delete(direction);
  }

  stop(): void {
    this.held.clear();
  }

  /** Applies the held keys for one frame. */
  update(deltaSeconds: number): void {
    const direction = new Vector2();
    for (const { x, y } of this.held) direction.add({ x, y });
    if (direction.lengthSq() === 0) return;
    // Same speed in diagonal; the plan y axis points down, hence the opposite angle.
    const step = direction
      .setLength(WALK_SPEED * Math.min(deltaSeconds, MAX_FRAME))
      .rotateAround(new Vector2(), -this.controls.azimuthAngle);
    this.position = walk(this.position, step, this.obstacles);
    this.placeCamera();
  }

  /** Looks at `target`, or at the middle of the room when `target` is outside it (behind or in a wall). */
  private lookFrom(spot: Point, target: Point): void {
    const room = this.project?.rooms.map(roomInnerRect).find((r) => rectContains(r, spot));
    const inRoom = !room || rectContains(room, target);
    const { x, y } = inRoom ? target : rectCenter(room);
    void this.controls.rotateTo(
      Math.atan2(spot.x - x, spot.y - y),
      LEVEL - (inRoom ? FURNITURE_TILT : 0),
      false,
    );
  }

  private placeCamera(): void {
    void this.controls.moveTo(this.position.x, this.eyeHeight, this.position.y, false);
  }
}
