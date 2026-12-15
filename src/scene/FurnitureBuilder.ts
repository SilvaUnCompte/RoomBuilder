import { BoxGeometry, Group, Mesh } from 'three';
import type { Furniture } from '../model/types';
import type { Palette } from '../utils/colors';
import { pickableMesh } from './pickable';
import { edges, label, lambert } from './three-utils';

export function buildFurniture(item: Furniture, palette: Palette): Group {
  const group = new Group();
  const box = new Mesh(
    new BoxGeometry(item.width, item.height, item.length),
    lambert(palette.furniture(item.color)),
  );
  group.add(pickableMesh(box, { kind: 'furniture', furnitureId: item.id }));
  group.add(edges(box, palette.furnitureEdge));

  const name = label(item.name, 'furniture-label');
  name.position.y = item.height / 2;
  group.add(name);

  group.position.set(item.x, item.height / 2, item.y);
  group.rotation.y = (-item.rotation * Math.PI) / 180;
  return group;
}
