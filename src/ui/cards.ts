import type { EditorState } from '../model/EditorState';
import {
  clampAllOpenings,
  deleteRoom,
  duplicateFurniture,
  duplicateRoom,
  findFurniture,
  findRoom,
  rotateFurniture,
} from '../model/mutations';
import type { Store } from '../model/Store';
import { deleteTarget } from '../model/targets';
import type { Furniture, Opening, Project, Room } from '../model/types';
import { el } from '../utils/dom';
import { rectArea, roomInnerRect } from '../utils/geometry';
import { resizeAgainstWalls } from '../utils/snapping';
import { actionRow, choiceField, colorField, numberField, textField, toggleField } from './form';

const CM2_PER_M2 = 10_000;

const OPENING_TITLES: Record<Opening['type'], string> = {
  door: 'Door',
  window: 'Window',
  opening: 'Wall-less opening',
  outlet: 'Electrical outlet',
};

/** Room parameters, plus the selected opening of that room if any. */
export function roomCard(store: Store, editor: EditorState, room: Room): HTMLElement {
  const edit = (recipe: (room: Room) => void) =>
    store.update((project) => {
      const target = findRoom(project, room.id);
      if (!target) return;
      recipe(target);
      clampAllOpenings(target);
    });

  const selected = editor.state.selected;
  const opening =
    selected?.kind === 'opening' && selected.roomId === room.id
      ? room.openings.find((o) => o.id === selected.openingId)
      : undefined;

  return el(
    'div',
    { className: 'card' },
    textField('Name', room.name, (name) => edit((r) => (r.name = name))),
    el(
      'div',
      { className: 'field-grid cols-3' },
      numberField('Width', room.width, (v) => edit((r) => (r.width = v)), { min: 1 }),
      numberField('Length', room.length, (v) => edit((r) => (r.length = v)), { min: 1 }),
      numberField('Height', room.height, (v) => edit((r) => (r.height = v)), { min: 1 }),
    ),
    el(
      'div',
      { className: 'field-grid' },
      numberField('Position X', room.x, (v) => edit((r) => (r.x = v))),
      numberField('Position Y', room.y, (v) => edit((r) => (r.y = v))),
    ),
    opening
      ? openingFields(opening, (recipe) => edit((r) => recipe(r.openings.find((o) => o.id === opening.id)!)))
      : null,
    el(
      'div',
      { className: 'card-footer' },
      toggleField('Outdoor', room.outdoor ?? false, (outdoor) => edit((r) => (r.outdoor = outdoor))),
      actionRow(
        {
          text: 'Duplicate',
          onClick: () => {
            let copyId = '';
            store.update((project) => (copyId = duplicateRoom(project, room).id));
            editor.set({ focusedRoomId: copyId, selected: undefined });
          },
        },
        {
          text: 'Delete',
          danger: true,
          onClick: () => store.update((project) => deleteRoom(project, room.id)),
        },
      ),
      el('span', {
        className: 'room-area',
        textContent: `${(rectArea(roomInnerRect(room)) / CM2_PER_M2).toFixed(2)} m²`,
      }),
    ),
  );
}

function openingFields(opening: Opening, edit: (recipe: (opening: Opening) => void) => void): HTMLElement {
  const fields: (HTMLElement | null)[] = [
    numberField('Width', opening.width, (v) => edit((o) => (o.width = v)), { min: 1 }),
    numberField('Height', opening.height, (v) => edit((o) => (o.height = v)), { min: 1 }),
    numberField('Position', opening.offset, (v) => edit((o) => (o.offset = v)), { min: 0 }),
  ];
  if (opening.sillHeight !== undefined) {
    const label = opening.type === 'window' ? 'Sill height' : 'Height from floor';
    fields.push(numberField(label, opening.sillHeight, (v) => edit((o) => (o.sillHeight = v)), { min: 0 }));
  }
  const doorFields =
    opening.type === 'door'
      ? [
          choiceField(
            'Leaves',
            opening.double ? 'double' : 'single',
            [
              ['single', 'Single'],
              ['double', 'Double'],
            ],
            (leaves) => edit((o) => (o.double = leaves === 'double')),
          ),
          // A double door is hinged on both sides.
          opening.double
            ? null
            : choiceField(
                'Hinge',
                opening.hinge ?? 'left',
                [
                  ['left', 'Left'],
                  ['right', 'Right'],
                ],
                (hinge) => edit((o) => (o.hinge = hinge)),
              ),
          choiceField(
            'Swing',
            opening.swing ?? 'in',
            [
              ['in', 'Into the room'],
              ['out', 'Outward'],
            ],
            (swing) => edit((o) => (o.swing = swing)),
          ),
        ]
      : [];
  return el(
    'section',
    { className: 'opening-fields' },
    el('h3', { textContent: OPENING_TITLES[opening.type] }),
    el('div', { className: 'field-grid' }, ...fields),
    ...doorFields,
  );
}

export function furnitureCard(store: Store, editor: EditorState, item: Furniture): HTMLElement {
  const edit = (recipe: (item: Furniture, project: Project) => void) =>
    store.update((project) => {
      const target = findFurniture(project, item.id);
      if (target) recipe(target, project);
    });
  const resize = (recipe: (item: Furniture) => void) =>
    edit((target, project) => resizeAgainstWalls(project, target, recipe));

  return el(
    'div',
    { className: 'card' },
    textField('Name', item.name, (name) => edit((f) => (f.name = name))),
    el(
      'div',
      { className: 'field-grid cols-3' },
      numberField('Width', item.width, (v) => resize((f) => (f.width = v)), { min: 1 }),
      numberField('Length', item.length, (v) => resize((f) => (f.length = v)), { min: 1 }),
      numberField('Height', item.height, (v) => edit((f) => (f.height = v)), { min: 1 }),
    ),
    item.modelId ? null : colorField('Color', item.color, (color) => edit((f) => (f.color = color))),
    actionRow(
      { text: 'Rotate 90° (R)', onClick: () => edit(rotateFurniture) },
      {
        text: 'Duplicate',
        onClick: () => {
          let copyId = '';
          store.update((project) => (copyId = duplicateFurniture(project, item).id));
          editor.set({ selected: { kind: 'furniture', furnitureId: copyId } });
        },
      },
      {
        text: 'Delete',
        danger: true,
        onClick: () =>
          store.update((project) => deleteTarget(project, { kind: 'furniture', furnitureId: item.id })),
      },
    ),
  );
}

/** Puts the keyboard focus on the first field of the selected opening (context menu "change size"). */
export function focusOpeningFields(): void {
  document.querySelector<HTMLInputElement>('.opening-fields input')?.focus();
}
