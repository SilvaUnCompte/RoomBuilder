import { Color, Mesh, MeshLambertMaterial, Object3D } from 'three';
import { targetKey, type Target } from '../model/EditorState';
import { COLORS, HIGHLIGHT_MIX } from '../utils/colors';

interface PickableData {
  target: Target;
  baseColor: Color;
  baseOpacity: number;
}

const HIGHLIGHT_MIN_OPACITY = 0.5;
const hoverColor = new Color(COLORS.hover);
const selectedColor = new Color(COLORS.selected);

/** Creates a mesh that can be hovered/selected. Each pickable owns its material so it can be tinted. */
export function pickableMesh<T extends Mesh>(mesh: T, target: Target): T {
  const material = mesh.material as MeshLambertMaterial;
  const data: PickableData = { target, baseColor: material.color.clone(), baseOpacity: material.opacity };
  mesh.userData.pickable = data;
  return mesh;
}

export function pickableData(object: Object3D): PickableData | undefined {
  return object.userData.pickable as PickableData | undefined;
}

/** Tints every pickable under `root`: red when selected, blue when looked at (hovered, flagged). */
export function applyHighlights(root: Object3D, lookedAt: (Target | undefined)[], selected?: Target): void {
  const lookedAtKeys = new Set(lookedAt.filter((t) => t !== undefined).map(targetKey));
  const selectedKey = targetKey(selected);
  root.traverse((object) => {
    const data = pickableData(object);
    if (!data) return;
    const material = (object as Mesh).material as MeshLambertMaterial;
    const key = targetKey(data.target);
    const highlight = key === selectedKey ? selectedColor : lookedAtKeys.has(key) ? hoverColor : undefined;
    material.color.copy(data.baseColor);
    material.opacity = data.baseOpacity;
    if (highlight) {
      material.color.lerp(highlight, HIGHLIGHT_MIX);
      material.opacity = Math.max(data.baseOpacity, HIGHLIGHT_MIN_OPACITY);
    }
  });
}
