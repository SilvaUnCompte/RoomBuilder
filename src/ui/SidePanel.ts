import { targetKey, type EditorState } from '../model/EditorState';
import type { Store } from '../model/Store';
import { el } from '../utils/dom';
import { furnitureCard, roomCard } from './cards';
import { rangeField } from './form';

/** Limits (cm) of the person height slider. */
const PERSON_HEIGHT = { min: 120, max: 220 };

interface SidePanelActions {
  addRoom(): void;
  addFurniture(anchor: HTMLElement): void;
  focusRoom(roomId: string): void;
  focusFurniture(furnitureId: string): void;
}

interface ListItem {
  name: string;
  detail: string;
  /** focused = blue (room being edited), selected = red. */
  state?: 'focused' | 'selected';
  card?: () => HTMLElement;
  onClick: () => void;
}

/** Right panel listing rooms or furniture; the active item unfolds its parameter card. */
export function createSidePanel(store: Store, editor: EditorState, actions: SidePanelActions): HTMLElement {
  const title = el('h2');
  const addButton = el('button', { className: 'add-button', textContent: '+' });
  const list = el('ul', { className: 'item-list' });
  const personSettings = el(
    'div',
    { className: 'person-settings' },
    rangeField('Your height', editor.state.personHeight, (personHeight) => editor.set({ personHeight }), {
      ...PERSON_HEIGHT,
      format: (cm) => `${(cm / 100).toFixed(2)} m`,
    }),
  );
  const root = el(
    'aside',
    { className: 'side-panel panel' },
    personSettings,
    el('header', {}, title, addButton),
    list,
  );

  const roomItems = (): ListItem[] =>
    store.state.rooms.map((room) => {
      const focused = room.id === editor.state.focusedRoomId;
      return {
        name: room.name,
        detail: `${room.width} × ${room.length} cm`,
        state: focused ? 'focused' : undefined,
        card: focused ? () => roomCard(store, editor, room) : undefined,
        onClick: () => actions.focusRoom(room.id),
      };
    });

  const furnitureItems = (): ListItem[] =>
    store.state.furniture.map((item) => {
      const { selected } = editor.state;
      const active = selected?.kind === 'furniture' && selected.furnitureId === item.id;
      return {
        name: item.name,
        detail: `${item.width} × ${item.length} × ${item.height} cm`,
        state: active ? 'selected' : undefined,
        card: active ? () => furnitureCard(store, editor, item) : undefined,
        onClick: () => actions.focusFurniture(item.id),
      };
    });

  const render = () => {
    const roomMode = editor.state.mode === 'room';
    title.textContent = roomMode ? 'Rooms' : 'Furniture';
    addButton.title = roomMode ? 'Add a room' : 'Add furniture';
    addButton.onclick = roomMode ? actions.addRoom : () => actions.addFurniture(addButton);

    const items = roomMode ? roomItems() : furnitureItems();
    list.replaceChildren(
      ...items.map((item) =>
        el(
          'li',
          { className: item.state ?? '' },
          el(
            'div',
            { className: 'item-header', onclick: item.onClick },
            el('span', { className: 'item-name', textContent: item.name }),
            el('span', { className: 'item-detail', textContent: item.detail }),
          ),
          item.card?.(),
        ),
      ),
    );
    if (items.length === 0) list.append(el('li', { className: 'empty', textContent: 'Nothing yet' }));
    list.querySelector('li.focused, li.selected')?.scrollIntoView({ block: 'nearest' });
  };

  // Hover changes constantly: only re-render when something shown in the panel changed.
  let lastKey = '';
  editor.onChange((state) => {
    personSettings.hidden = state.view !== 'pov';
    const key = [state.mode, state.focusedRoomId, targetKey(state.selected)].join('|');
    if (key === lastKey) return;
    lastKey = key;
    render();
  });
  personSettings.hidden = editor.state.view !== 'pov';
  store.onChange(render);
  render();
  return root;
}
