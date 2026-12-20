import { delMany, get, keys, set } from 'idb-keyval';
import { createId } from './factories';
import type { Store } from './Store';

/** 3D model files (.glb) are kept in IndexedDB: too big for localStorage, and shared by duplicated pieces. */
const KEY_PREFIX = 'model/';
const CLEANUP_DELAY_MS = 1000;

export async function saveModel(data: ArrayBuffer, id = createId()): Promise<string> {
  await set(KEY_PREFIX + id, data);
  return id;
}

export async function loadModel(id: string): Promise<ArrayBuffer> {
  const data = await get<ArrayBuffer>(KEY_PREFIX + id);
  if (!data) throw new Error(`Missing 3D model ${id}`);
  return data;
}

/** Models as data URLs, to embed them in an exported JSON file. */
export async function exportModels(ids: Iterable<string>): Promise<Record<string, string>> {
  const entries = await Promise.all(
    [...new Set(ids)].map(async (id) => [id, await toDataUrl(await loadModel(id))] as const),
  );
  return Object.fromEntries(entries);
}

export async function importModels(models: Record<string, string>): Promise<void> {
  await Promise.all(
    Object.entries(models).map(async ([id, url]) => saveModel(await (await fetch(url)).arrayBuffer(), id)),
  );
}

/** Deletes the models no longer used by the project, its undo/redo history included. Runs at startup too. */
export function enableModelCleanup(store: Store): void {
  let timer: number | undefined;
  const cleanup = async () => {
    const stored = await keys();
    // Read the project after the await: it may have changed meanwhile.
    const used = new Set(
      store.reachableStates.flatMap((p) => p.furniture.map((f) => KEY_PREFIX + f.modelId)),
    );
    const unused = stored.filter((key) => String(key).startsWith(KEY_PREFIX) && !used.has(String(key)));
    if (unused.length) await delMany(unused);
  };
  const schedule = () => {
    clearTimeout(timer);
    timer = window.setTimeout(
      () => cleanup().catch((error) => console.warn('Model cleanup failed', error)),
      CLEANUP_DELAY_MS,
    );
  };
  store.onChange(schedule);
  schedule();
}

function toDataUrl(data: ArrayBuffer): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(new Blob([data], { type: 'model/gltf-binary' }));
  });
}
