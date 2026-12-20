import { BoxGeometry, Group, Mesh } from 'three';
import type { Furniture } from '../model/types';
import type { Palette } from '../utils/colors';
import { getModel } from './modelCache';
import { pickableMesh } from './pickable';
import { edges, label, lambert } from './three-utils';

export function buildFurniture(item: Furniture, palette: Palette): Group {
  const group = new Group();
  const model = item.modelId ? getModel(item.modelId) : undefined;
  // With a 3D model, the box stays for picking and highlighting but is invisible at rest.
  const box = new Mesh(
    new BoxGeometry(item.width, item.height, item.length),
    lambert(palette.furniture(item.color), model ? 0 : 1),
  );
  group.add(pickableMesh(box, { kind: 'furniture', furnitureId: item.id }));
  group.add(edges(box, palette.furnitureEdge));

  if (model) {
    // Stretched to fill the footprint and height, whatever the model proportions.
    const fitted = new Group().add(model.template.clone());
    fitted.scale.set(item.width / model.size.x, item.height / model.size.y, item.length / model.size.z);
    group.add(fitted);
  }

  const name = label(item.name, 'furniture-label');
  name.position.y = item.height / 2;
  group.add(name);

  group.position.set(item.x, item.height / 2, item.y);
  group.rotation.y = (-item.rotation * Math.PI) / 180;
  return group;
}
