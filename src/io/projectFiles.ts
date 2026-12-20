import { createFurniture } from '../model/factories';
import { exportModels, importModels, saveModel } from '../model/modelStore';
import { parseProject } from '../model/schema';
import type { Store } from '../model/Store';
import type { Furniture } from '../model/types';
import { parseModel } from '../scene/modelCache';
import type { SceneManager } from '../scene/SceneManager';
import { toast } from '../ui/toast';
import { downloadBlob, pickFile } from '../utils/download';

const BASE_NAME = 'appart-planner';
/** glTF lengths are in meters. */
const CM_PER_GLTF_UNIT = 100;

/** Exports the plan, with the 3D models it uses embedded. */
export async function exportJson(store: Store): Promise<void> {
  const modelIds = store.state.furniture.flatMap((f) => (f.modelId ? [f.modelId] : []));
  const data = { ...store.state, models: await exportModels(modelIds) };
  downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `${BASE_NAME}.json`);
}

/** Replaces the project with a JSON file chosen by the user. Returns true on success. */
export async function importJson(store: Store): Promise<boolean> {
  const file = await pickFile('.json,application/json');
  try {
    const data = JSON.parse(await file.text());
    const project = parseProject(data);
    if (data.models) await importModels(data.models);
    store.replace(project);
    toast('Plan imported');
    return true;
  } catch (error) {
    console.warn('Invalid project file', error);
    toast('Invalid file: this is not an Appart Planner plan', 'error');
    return false;
  }
}

/** Creates a piece of furniture from a .glb file, at the model's real size. */
export async function importGlbFurniture(overrides: Partial<Furniture>): Promise<Furniture | undefined> {
  const file = await pickFile('.glb,model/gltf-binary');
  try {
    const data = await file.arrayBuffer();
    const { size } = await parseModel(data);
    const cm = (value: number) => Math.max(1, Math.round(value * CM_PER_GLTF_UNIT));
    return createFurniture({
      ...overrides,
      name: file.name.replace(/\.glb$/i, ''),
      width: cm(size.x),
      length: cm(size.z),
      height: cm(size.y),
      modelId: await saveModel(data),
    });
  } catch (error) {
    console.warn('Invalid 3D model', error);
    toast('Invalid file: this is not a readable .glb model', 'error');
    return undefined;
  }
}

export function exportPng(scene: SceneManager): void {
  scene.exportImage().toBlob((blob) => blob && downloadBlob(blob, `${BASE_NAME}.png`), 'image/png');
}
