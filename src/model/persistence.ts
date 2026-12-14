import { parseProject } from './schema';
import type { Store } from './Store';
import type { Project } from './types';

const STORAGE_KEY = 'appart-planner/project';
const SAVE_DELAY_MS = 400;

export function loadSavedProject(): Project | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? parseProject(JSON.parse(raw)) : null;
  } catch (error) {
    console.warn('Ignoring invalid saved project', error);
    return null;
  }
}

export function enableAutosave(store: Store): void {
  let timer: number | undefined;
  store.onChange((project) => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
      } catch (error) {
        console.warn('Autosave failed', error);
      }
    }, SAVE_DELAY_MS);
  });
}
