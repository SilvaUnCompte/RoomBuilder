import type { EditorState } from '../model/EditorState';
import type { Store } from '../model/Store';
import { findFurniture, rotateFurniture, snapFurnitureRotation } from '../model/mutations';
import { deleteTarget, isDeletable } from '../model/targets';
import { toggleHelp } from './HelpOverlay';

/** All keyboard shortcuts live here. */
export function registerShortcuts(store: Store, editor: EditorState): void {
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
