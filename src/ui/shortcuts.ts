import type { EditorState } from '../model/EditorState';
import type { CameraRig } from '../scene/CameraRig';
import type { Store } from '../model/Store';
import { findFurniture, rotateFurniture, snapFurnitureRotation } from '../model/mutations';
import { deleteTarget, isDeletable } from '../model/targets';
import { toggleHelp } from './HelpOverlay';

/** Plan direction (x, y) of each arrow key; plan y points down on screen. */
const ARROWS: Record<string, { x: number; y: number }> = {
  arrowleft: { x: -1, y: 0 },
  arrowright: { x: 1, y: 0 },
  arrowup: { x: 0, y: -1 },
  arrowdown: { x: 0, y: 1 },
};
/** Furniture nudge (cm) per arrow key press, and with Shift. */
const NUDGE_STEP = 1;
const NUDGE_STEP_SHIFT = 10;

/** All keyboard shortcuts live here. */
export function registerShortcuts(store: Store, editor: EditorState, rig: CameraRig): void {
  // Holding an arrow key nudges in a single undo step (a lost keyup ends it on blur).
  window.addEventListener('keyup', (event) => {
    if (event.key.toLowerCase() in ARROWS) store.endTransaction();
  });
  window.addEventListener('blur', () => store.endTransaction());
  window.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    const key = event.key.toLowerCase();
    const ctrl = event.ctrlKey || event.metaKey;

    if (ctrl && key === 'z') {
      if (event.shiftKey) store.redo();
      else store.undo();
    } else if (ctrl && key === 'y') {
      store.redo();
    } else if (key === 'tab' && !ctrl) {
      editor.setMode(editor.state.mode === 'room' ? 'furniture' : 'room');
    } else if (key === 'v' && !ctrl) {
      editor.set({ view: editor.state.view === 'top' ? 'iso' : 'top' });
    } else if (event.key === '?') {
      toggleHelp();
    } else if (key === 'r' && !ctrl) {
      rotateSelection(store, editor);
    } else if (key === 'escape') {
      if (editor.state.selected) editor.clearSelection();
      else editor.set({ focusedRoomId: undefined });
    } else if (key in ARROWS && !ctrl) {
      moveSelectionOrCamera(store, editor, rig, event);
    } else if (key === 'delete' || key === 'backspace') {
      deleteSelection(store, editor);
    } else {
      return;
    }
    event.preventDefault();
  });
}

function deleteSelection(store: Store, editor: EditorState): void {
  const { selected, view } = editor.state;
  if (!selected || view !== 'top' || !isDeletable(selected)) return;
  store.update((project) => deleteTarget(project, selected));
  editor.clearSelection();
}

function rotateSelection(store: Store, editor: EditorState): void {
  const { selected, view, rotating } = editor.state;
  if (selected?.kind !== 'furniture' || view !== 'top') return;
  // With the rotation ring shown, R snaps to the nearest quarter turn instead.
  const rotate = rotating ? snapFurnitureRotation : rotateFurniture;
  store.update((project) => {
    const item = findFurniture(project, selected.furnitureId);
    if (item) rotate(item);
  });
}

/** Nudges the selected piece in the top view, otherwise pans the camera. */
function moveSelectionOrCamera(
  store: Store,
  editor: EditorState,
  rig: CameraRig,
  event: KeyboardEvent,
): void {
  const direction = ARROWS[event.key.toLowerCase()];
  const { selected, view } = editor.state;
  if (selected?.kind !== 'furniture' || view !== 'top') {
    rig.pan(direction.x, -direction.y);
    return;
  }
  const step = event.shiftKey ? NUDGE_STEP_SHIFT : NUDGE_STEP;
  if (!event.repeat) {
    store.endTransaction();
    store.beginTransaction();
  }
  store.update((project) => {
    const item = findFurniture(project, selected.furnitureId);
    if (!item) return;
    item.x += direction.x * step;
    item.y += direction.y * step;
  });
}
