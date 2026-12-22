import { el } from '../utils/dom';

const SHORTCUTS: [string, string][] = [
  ['Tab', 'Switch between room and furniture mode'],
  ['V', 'Switch between map, 40° and POV view'],
  ['R', 'Rotate the selected piece by 90° (rotation ring shown: snap to the nearest 90°)'],
  ['Arrow keys', 'Move the selected piece by 1 cm (Shift: 10 cm), or the camera if nothing is selected'],
  ['Arrow keys (POV view)', 'Walk forwards, backwards and sideways'],
  ['Delete', 'Delete the selected piece, opening or outlet'],
  ['Esc', 'Deselect, then leave the room'],
  ['Ctrl+Z / Ctrl+Y', 'Undo / redo'],
  ['Mouse wheel', 'Zoom'],
  ['Left-click drag', 'Move the camera (or the selected element)'],
  [
    'Right-click a piece',
    'Show its dimensions or its rotation ring (drag it in 1° steps or click its angle to type one)',
  ],
  ['Middle- or right-click drag', 'Orbit the camera (40° view)'],
  ['Click and drag (POV view)', 'Look around and turn'],
  ['?', 'Show / hide this help'],
];

let overlay: HTMLElement | undefined;

export function toggleHelp(): void {
  if (overlay) {
    overlay.remove();
    overlay = undefined;
    return;
  }
  overlay = el(
    'div',
    { className: 'help-overlay', onclick: toggleHelp },
    el(
      'div',
      { className: 'help-card panel', onclick: (event: Event) => event.stopPropagation() },
      el('h2', { textContent: 'Shortcuts' }),
      el(
        'dl',
        {},
        ...SHORTCUTS.flatMap(([keys, text]) => [
          el('dt', {}, el('kbd', { textContent: keys })),
          el('dd', { textContent: text }),
        ]),
      ),
    ),
  );
  document.body.append(overlay);
}
