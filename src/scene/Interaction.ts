import type { EditorState, Target } from '../model/EditorState';
import type { Store } from '../model/Store';
import type { Point } from '../utils/geometry';
import type { Pick, SceneManager } from './SceneManager';

/** Movement (px) above which a press is a drag and not a click. */
const CLICK_TOLERANCE = 5;
const LEFT_BUTTON = 0;

export interface DragHandler {
  /** Receives the floor point under the pointer. */
  move(point: Point): void;
}

export interface InteractionHooks {
  /** Called after a click in the map view, with the resolved target (if any). */
  onClick(target: Target | undefined, point: Point | undefined, clientX: number, clientY: number): void;
  /** Called on right-click in the map view, with the resolved target (if any). */
  onContextMenu(target: Target | undefined, clientX: number, clientY: number): void;
  /** Returns a handler when pressing there (on this raw target, if any) should drag instead of panning the camera. */
  dragFor(target: Target | undefined, start: Point): DragHandler | undefined;
}

/** Translates pointer events on the canvas into hover, selection, clicks and element drags. */
export class Interaction {
  private readonly scene: SceneManager;
  private readonly editor: EditorState;
  private readonly store: Store;
  private readonly hooks: InteractionHooks;
  private pressStart?: { x: number; y: number };
  private drag?: { handler: DragHandler; started: boolean };

  constructor(scene: SceneManager, editor: EditorState, store: Store, hooks: InteractionHooks) {
    this.scene = scene;
    this.editor = editor;
    this.store = store;
    this.hooks = hooks;
    const canvas = scene.canvas;
    // Capture phase: decide about dragging before the camera controls see the event.
    canvas.parentElement!.addEventListener('pointerdown', this.onPointerDown, { capture: true });
    canvas.addEventListener('pointermove', this.onHover);
    canvas.addEventListener('pointerup', this.onCanvasPointerUp);
    canvas.addEventListener('contextmenu', this.onContextMenu);
    canvas.addEventListener('pointerleave', () => this.editor.set({ hovered: undefined }));
    window.addEventListener('pointermove', this.onDragMove);
    window.addEventListener('pointerup', this.onDragEnd);
  }

  private get editable(): boolean {
    return this.editor.state.view === 'top';
  }

  /** The POV view is for looking around only. */
  private get pickingEnabled(): boolean {
    return this.editor.state.view !== 'pov';
  }

  private onHover = (event: PointerEvent): void => {
    if (event.buttons !== 0 || !this.pickingEnabled) return;
    const hovered = this.resolve(this.pickRaw(event)?.target);
    this.editor.set({ hovered });
    this.scene.canvas.style.cursor = hovered ? 'pointer' : 'default';
  };

  private onPointerDown = (event: PointerEvent): void => {
    if (event.button !== LEFT_BUTTON || event.target !== this.scene.canvas) return;
    this.pressStart = { x: event.clientX, y: event.clientY };
    if (!this.editable) return;
    const raw = this.pickRaw(event);
    const start = this.scene.floorPoint(event.clientX, event.clientY);
    const handler = start && this.hooks.dragFor(raw?.target, start);
    if (!handler) return;
    this.drag = { handler, started: false };
    this.scene.rig.setInteractive(false);
  };

  private onDragMove = (event: PointerEvent): void => {
    if (!this.drag || !this.pressStart || this.isClick(event)) return;
    if (!this.drag.started) {
      this.store.beginTransaction();
      this.drag.started = true;
      this.scene.canvas.style.cursor = 'grabbing';
    }
    const point = this.scene.floorPoint(event.clientX, event.clientY);
    if (point) this.drag.handler.move(point);
  };

  private onDragEnd = (): void => {
    if (!this.drag) return;
    if (this.drag.started) this.store.endTransaction();
    this.drag = undefined;
    this.scene.rig.setInteractive(true);
    this.scene.canvas.style.cursor = 'default';
  };

  private onCanvasPointerUp = (event: PointerEvent): void => {
    const isClick = event.button === LEFT_BUTTON && this.pressStart && this.isClick(event);
    this.pressStart = undefined;
    if (isClick && this.pickingEnabled) this.click(event);
  };

  private onContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
    if (this.editable)
      this.hooks.onContextMenu(this.resolve(this.pickRaw(event)?.target), event.clientX, event.clientY);
  };

  private isClick(event: PointerEvent): boolean {
    const start = this.pressStart!;
    return Math.hypot(event.clientX - start.x, event.clientY - start.y) <= CLICK_TOLERANCE;
  }

  private pickRaw(event: MouseEvent): Pick | undefined {
    const kinds =
      this.editor.state.mode === 'room' ? (['room', 'wall', 'opening'] as const) : (['furniture'] as const);
    return this.scene.pick(event.clientX, event.clientY, kinds);
  }

  /** In room mode, anything outside the focused room is treated as the room itself. */
  private resolve(raw: Target | undefined): Target | undefined {
    if (!raw || raw.kind === 'furniture') return raw;
    const { focusedRoomId } = this.editor.state;
    if (raw.roomId !== focusedRoomId) return { kind: 'room', roomId: raw.roomId };
    return raw.kind === 'room' ? undefined : raw;
  }

  private click(event: PointerEvent): void {
    const raw = this.pickRaw(event);
    const target = this.resolve(raw?.target);
    const { selected, focusedRoomId } = this.editor.state;
    this.editor.set({ flagged: undefined });
    if (!target) {
      // First click in the void drops the selection, the next one leaves the room.
      if (selected) this.editor.clearSelection();
      else if (!raw) this.editor.set({ focusedRoomId: undefined });
    } else if (target.kind === 'room' && target.roomId !== focusedRoomId) {
      this.editor.set({ focusedRoomId: target.roomId, selected: undefined });
    } else {
      this.editor.set({ selected: target });
    }
    // Focus may have changed what the pointer is over.
    this.editor.set({ hovered: this.resolve(raw?.target) });
    if (this.editable) this.hooks.onClick(target, raw?.point, event.clientX, event.clientY);
  }
}
