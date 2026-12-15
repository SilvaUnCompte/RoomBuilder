import type { Target } from './EditorState';
import type { Project } from './types';

export function targetExists(project: Project, target: Target): boolean {
  switch (target.kind) {
    case 'furniture':
      return project.furniture.some((f) => f.id === target.furnitureId);
    case 'opening':
      return project.rooms.some((r) => r.openings.some((o) => o.id === target.openingId));
    default:
      return project.rooms.some((r) => r.id === target.roomId);
  }
}

type DeletableTarget = Extract<Target, { kind: 'furniture' | 'opening' }>;

/** Walls and rooms are not deletable from the scene (rooms are deleted from the panel). */
export const isDeletable = (target: Target): target is DeletableTarget =>
  target.kind === 'furniture' || target.kind === 'opening';

export function deleteTarget(project: Project, target: DeletableTarget): void {
  if (target.kind === 'furniture') {
    project.furniture = project.furniture.filter((f) => f.id !== target.furnitureId);
    return;
  }
  const room = project.rooms.find((r) => r.id === target.roomId);
  if (room) room.openings = room.openings.filter((o) => o.id !== target.openingId);
}
