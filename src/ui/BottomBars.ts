import { el } from '../utils/dom';

interface IoActions {
  importJson(): void;
  exportJson(): void;
  exportPng(): void;
}

/** Bottom-right import / export buttons. */
export function createIoBar(actions: IoActions): HTMLElement {
  const button = (text: string, onclick: () => void, title: string) =>
    el('button', { className: 'tool-button', textContent: text, onclick, title });
  return el(
    'div',
    { className: 'io-bar panel' },
    button('Import JSON', actions.importJson, 'Replaces the current plan (Ctrl+Z to undo)'),
    button('Export JSON', actions.exportJson, 'Downloads the plan as JSON'),
    button('Export PNG', actions.exportPng, 'Top-view image, with the dimensions currently shown'),
  );
}
