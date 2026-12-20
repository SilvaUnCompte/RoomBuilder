import {
  Box3,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  EdgesGeometry,
  Line,
  LineSegments,
  LineBasicMaterial,
  Mesh,
  MeshLambertMaterial,
  Object3D,
  RepeatWrapping,
  type Texture,
  Vector3,
  type ColorRepresentation,
} from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import type { Point, Rect } from '../utils/geometry';

/** Plan (x, y) + height -> world. The plan y axis maps to world z. */
export const toWorld = (p: Point, height = 0): Vector3 => new Vector3(p.x, height, p.y);

export function lambert(color: ColorRepresentation, opacity = 1): MeshLambertMaterial {
  return new MeshLambertMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 });
}

/** Axis-aligned box standing on `bottom`, covering `rect` in plan. */
export function boxFromRect(rect: Rect, bottom: number, top: number, material: MeshLambertMaterial): Mesh {
  const mesh = new Mesh(
    new BoxGeometry(rect.maxX - rect.minX, top - bottom, rect.maxY - rect.minY),
    material,
  );
  mesh.position.set((rect.minX + rect.maxX) / 2, (bottom + top) / 2, (rect.minY + rect.maxY) / 2);
  return mesh;
}

/** Outline of a mesh's geometry, placed like the mesh. */
export function edges(mesh: Mesh, color: ColorRepresentation): LineSegments {
  const lines = new LineSegments(new EdgesGeometry(mesh.geometry), new LineBasicMaterial({ color }));
  lines.position.copy(mesh.position);
  lines.rotation.copy(mesh.rotation);
  return lines;
}

export function polyline(points: Point[], height: number, color: ColorRepresentation): Line {
  const geometry = new BufferGeometry().setFromPoints(points.map((p) => toWorld(p, height)));
  return new Line(geometry, new LineBasicMaterial({ color }));
}

export function label(text: string, className: string): CSS2DObject {
  const div = document.createElement('div');
  div.className = className;
  div.textContent = text;
  return new CSS2DObject(div);
}

export const rectToBox = (rect: Rect, height: number): Box3 =>
  new Box3(new Vector3(rect.minX, 0, rect.minY), new Vector3(rect.maxX, height, rect.maxY));

const HATCH_TILE_PX = 32;
const hatchTextures = new Map<string, Texture>();

/** Tileable diagonal hatching, shared per color (never disposed with the meshes). */
export function hatchTexture(color: string): Texture {
  let texture = hatchTextures.get(color);
  if (texture) return texture;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = HATCH_TILE_PX;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, HATCH_TILE_PX, HATCH_TILE_PX);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  // The two corner strokes join across tiles into continuous diagonals.
  ctx.moveTo(0, HATCH_TILE_PX);
  ctx.lineTo(HATCH_TILE_PX, 0);
  ctx.moveTo(-HATCH_TILE_PX / 2, HATCH_TILE_PX / 2);
  ctx.lineTo(HATCH_TILE_PX / 2, -HATCH_TILE_PX / 2);
  ctx.moveTo(HATCH_TILE_PX / 2, HATCH_TILE_PX * 1.5);
  ctx.lineTo(HATCH_TILE_PX * 1.5, HATCH_TILE_PX / 2);
  ctx.stroke();
  texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  hatchTextures.set(color, texture);
  return texture;
}

/** Removes all children, disposing their GPU resources and CSS2D label nodes. */
export function clearGroup(group: Object3D): void {
  for (const child of [...group.children]) {
    child.traverse((object) => {
      if (object.userData.shared) return;
      const disposable = object as Object3D & {
        geometry?: { dispose(): void };
        material?: { dispose(): void };
      };
      disposable.geometry?.dispose();
      disposable.material?.dispose();
      // CSS2D labels keep a DOM node that must be removed explicitly.
      (object as Object3D & { element?: HTMLElement }).element?.remove();
    });
    group.remove(child);
  }
}
