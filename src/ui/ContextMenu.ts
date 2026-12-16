import { el } from '../utils/dom';

export interface MenuItem {
  label: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}

let current: HTMLElement | undefined;

export function closeContextMenu(): void {
  current?.remove();
  current = undefined;
}

/** Shows a single floating menu at the given screen position. */
export function openContextMenu(clientX: number, clientY: number, items: MenuItem[]): void {
  closeContextMenu();
  const menu = el(
    'div',
    { className: 'context-menu' },
    ...items.map((item) =>
      el('button', {
        textContent: item.label,
        className: item.danger ? 'danger' : '',
        disabled: item.disabled ?? false,
        onclick: () => {
          closeContextMenu();
          item.onClick();
        },
      }),
    ),
  );
  document.body.append(menu);
  // Keep the menu inside the window.
  const { width, height } = menu.getBoundingClientRect();
  menu.style.left = `${Math.min(clientX, window.innerWidth - width - 8)}px`;
  menu.style.top = `${Math.min(clientY, window.innerHeight - height - 8)}px`;
  current = menu;
}

window.addEventListener('pointerdown', (event) => {
  if (current && !current.contains(event.target as Node)) closeContextMenu();
});
window.addEventListener('wheel', closeContextMenu);
window.addEventListener('keydown', (event) => event.key === 'Escape' && closeContextMenu());
