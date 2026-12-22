import mitt from 'mitt';
import type { WallSide } from './types';

import type { PlanStyle } from '../utils/colors';

export type EditMode = 'room' | 'furniture';
/** In the order the V key goes through them. */
export const VIEW_MODES = ['top', 'iso', 'pov'] as const;
export type ViewMode = (typeof VIEW_MODES)[number];

export type Target =
  | { kind: 'room'; roomId: string }
  | { kind: 'wall'; roomId: string; side: WallSide }
  | { kind: 'opening'; roomId: string; openingId: string }
  | { kind: 'furniture'; furnitureId: string };

export function targetKey(target: Target | undefined): string {
  if (!target) return '';
  switch (target.kind) {
    case 'room':
      return `room:${target.roomId}`;
    case 'wall':
      return `wall:${target.roomId}:${target.side}`;
    case 'opening':
      return `opening:${target.openingId}`;
    case 'furniture':
      return `furniture:${target.furnitureId}`;
  }
}

interface EditorFields {
  mode: EditMode;
  view: ViewMode;
  showAllDimensions: boolean;
  planStyle: PlanStyle;
  /** Height (cm) of the person walking in the POV view. */
  personHeight: number;
  /** Room being edited in room mode (blue outline). */
  focusedRoomId?: string;
  hovered?: Target;
  selected?: Target;
  /** Element whose dimensions to its surroundings are displayed. */
  linksOf?: Target;
  /** Furniture showing its rotation ring. */
  rotating?: Target;
  /** Dimension being edited (red). */
  activeDimension?: string;
  /** Elements involved in the issue clicked in the console (blue). */
  flagged?: Target[];
}

const flaggedKey = (targets: Target[] | undefined) => (targets ?? []).map(targetKey).join(',');

const TARGET_FIELDS = new Set<keyof EditorFields>(['hovered', 'selected', 'linksOf', 'rotating']);

type EditorEvents = { change: EditorFields };

/** UI state that is not part of the project data (not saved, not undoable). */
export class EditorState {
  private fields: EditorFields = {
    mode: 'room',
    view: 'top',
    showAllDimensions: false,
    planStyle: 'color',
    personHeight: 175,
  };
  private readonly emitter = mitt<EditorEvents>();

  get state(): Readonly<EditorFields> {
    return this.fields;
  }

  onChange(handler: (state: EditorFields) => void): void {
    this.emitter.on('change', handler);
  }

  set(patch: Partial<EditorFields>): void {
    const changed = (Object.keys(patch) as (keyof EditorFields)[]).some((key) => {
      if (key === 'flagged') return flaggedKey(patch.flagged) !== flaggedKey(this.fields.flagged);
      if (TARGET_FIELDS.has(key)) {
        return (
          targetKey(patch[key] as Target | undefined) !== targetKey(this.fields[key] as Target | undefined)
        );
      }
      return patch[key] !== this.fields[key];
    });
    if (!changed) return;
    const next = { ...this.fields, ...patch };
    // Selecting something else hides the dimensions of the previous element.
    if (targetKey(next.selected) !== targetKey(next.linksOf)) {
      next.linksOf = undefined;
      next.activeDimension = undefined;
    }
    if (targetKey(next.selected) !== targetKey(next.rotating)) next.rotating = undefined;
    this.fields = next;
    this.emitter.emit('change', this.fields);
  }

  setMode(mode: EditMode): void {
    this.set({ mode, hovered: undefined, selected: undefined, focusedRoomId: undefined });
  }

  setView(view: ViewMode): void {
    this.set({ view, hovered: undefined });
  }

  clearSelection(): void {
    this.set({ selected: undefined });
  }
}
