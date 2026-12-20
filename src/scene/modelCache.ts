import mitt from 'mitt';
import { Box3, Object3D, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { loadModel } from '../model/modelStore';
import { toast } from '../ui/toast';

export interface LoadedModel {
  /** Model centered on the origin. Clones share its geometries and materials. */
  template: Object3D;
  /** Bounding box size, in the model units. */
  size: Vector3;
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const ready = new Map<string, LoadedModel>();
const pending = new Set<string>();
const emitter = mitt<{ loaded: string }>();

export async function parseModel(data: ArrayBuffer): Promise<LoadedModel> {
  const template = (await loader.parseAsync(data, '')).scene;
  const box = new Box3().setFromObject(template);
  template.position.sub(box.getCenter(new Vector3()));
  // Never disposed when the scene is rebuilt: the cache keeps using them.
  template.traverse((object) => (object.userData.shared = true));
  return { template, size: box.getSize(new Vector3()) };
}

/** Returns the model if already loaded, otherwise starts loading it and emits `loaded` when done. */
export function getModel(id: string): LoadedModel | undefined {
  const model = ready.get(id);
  if (!model && !pending.has(id)) {
    pending.add(id);
    loadModel(id)
      .then(parseModel)
      .then((loaded) => {
        ready.set(id, loaded);
        emitter.emit('loaded', id);
      })
      .catch((error) => {
        console.warn('Cannot load 3D model', error);
        toast('A 3D model could not be loaded', 'error');
      });
  }
  return model;
}

export function onModelLoaded(handler: () => void): void {
  emitter.on('loaded', handler);
}
