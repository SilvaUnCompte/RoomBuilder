import './style.css';
import { createDemoProject } from './model/demo';
import { createEditingHooks } from './editing/hooks';
import { FURNITURE_CATALOG, type FurniturePreset } from './model/catalog';
import { EditorState, targetKey } from './model/EditorState';
import { computeDimensions, overviewDimensions, type Dimension } from './dimensions/compute';
import { createFurniture, createRoom } from './model/factories';
import { findFurniture } from './model/mutations';
import type { Furniture } from './model/types';
import { enableAutosave, loadSavedProject } from './model/persistence';
import { Store } from './model/Store';
import { targetExists } from './model/targets';
import { DimensionLayer } from './scene/DimensionLayer';
import { Interaction } from './scene/Interaction';
import { RotationRing } from './scene/RotationRing';
import { enableModelCleanup } from './model/modelStore';
import { onModelLoaded } from './scene/modelCache';
import { SceneManager } from './scene/SceneManager';
import { rectToBox } from './scene/three-utils';
import { exportJson, exportPng, importGlbFurniture, importJson } from './io/projectFiles';
import { createIoBar } from './ui/BottomBars';
import { openContextMenu } from './ui/ContextMenu';
import { createErrorConsole } from './ui/ErrorConsole';
import { validate } from './validation/validate';
import { registerShortcuts } from './ui/shortcuts';
import { createSidePanel } from './ui/SidePanel';
import { createToolbar } from './ui/Toolbar';
import { INDOOR_PALETTES, PALETTES } from './utils/colors';
import { el } from './utils/dom';
import {
  expandRect,
  furnitureRect,
  normalizeAngle,
  roomInnerRect,
  unionRects,
  type Rect,
} from './utils/geometry';

const NEW_ROOM_GAP = 100;
/** Space (cm) kept around an element the camera focuses on, to keep some context. */
const FOCUS_MARGIN = 150;
/** Approximate screen space taken by the floating panels. */
const UI_INSETS = { left: 210, right: 310, top: 0, bottom: 150 };

const store = new Store(loadSavedProject() ?? createDemoProject());
const editor = new EditorState();
enableAutosave(store);
enableModelCleanup(store);

const viewport = el('div', { className: 'viewport' });
document.querySelector('#app')!.append(viewport);
const scene = new SceneManager(viewport);
scene.insets = UI_INSETS;
new Interaction(scene, editor, store, createEditingHooks(store, editor));
registerShortcuts(store, editor, scene.rig);

const actions = {
  fitAll: () => scene.fit(),
  addRoom() {
    const { rooms, wallThickness } = store.state;
    const bounds = unionRects(rooms.map(roomInnerRect));
    const room = createRoom({ x: bounds ? bounds.maxX + wallThickness * 2 + NEW_ROOM_GAP : 0 });
    store.update((project) => project.rooms.push(room));
    editor.set({ focusedRoomId: room.id, selected: undefined });
  },
  addFurniture(anchor: HTMLElement) {
    const insert = (item: Furniture) => {
      store.update((project) => project.furniture.push(item));
      editor.set({ selected: { kind: 'furniture', furnitureId: item.id } });
    };
    // New furniture appears at the center of the view.
    const add =
      (preset: Partial<FurniturePreset> = {}) =>
      () =>
        insert(createFurniture({ ...preset, ...scene.viewCenter() }));
    const { left, bottom } = anchor.getBoundingClientRect();
    openContextMenu(left, bottom + 4, [
      { label: 'Custom piece', onClick: add() },
      {
        label: 'From .glb',
        onClick: async () => {
          const item = await importGlbFurniture(scene.viewCenter());
          if (item) insert(item);
        },
      },
      ...FURNITURE_CATALOG.map((preset) => ({
        label: `${preset.name} · ${preset.width}×${preset.length}`,
        onClick: add(preset),
      })),
    ]);
  },
  focusRoom(roomId: string) {
    editor.set({ focusedRoomId: roomId, selected: undefined });
  },
  focusFurniture(furnitureId: string) {
    const item = store.state.furniture.find((f) => f.id === furnitureId);
    if (!item) return;
    editor.set({ selected: { kind: 'furniture', furnitureId } });
    focusArea(furnitureRect(item));
  },
};

const focusArea = (area: Rect) => scene.fit(rectToBox(expandRect(area, FOCUS_MARGIN), 0));

const errorConsole = createErrorConsole((issue) => {
  editor.set({ selected: undefined, flagged: issue.targets });
  focusArea(issue.area);
});

document.querySelector('#app')!.append(
  createToolbar(editor, actions),
  createSidePanel(store, editor, actions),
  errorConsole.root,
  createIoBar({
    exportJson: () => exportJson(store),
    async importJson() {
      if (!(await importJson(store))) return;
      editor.set({ selected: undefined, focusedRoomId: undefined, flagged: undefined });
      scene.fit();
    },
    exportPng() {
      // The export is always a plan, without hover / selection tints.
      buildScene(false);
      exportPng(scene);
      rebuild();
    },
  }),
);

let dimensions: Dimension[] = [];
const dimensionLayer = new DimensionLayer({
  onActivate: (id) => editor.set({ activeDimension: id }),
  onCommit(id, value) {
    const apply = dimensions.find((d) => d.id === id)?.apply;
    editor.set({ activeDimension: undefined });
    if (apply) store.update((project) => apply(project, value));
  },
  onCancel: () => editor.set({ activeDimension: undefined }),
});
scene.attach(dimensionLayer.group);

const renderDimensions = () => {
  dimensions = computeDimensions(store.state, editor.state.linksOf);
  if (editor.state.view === 'pov') dimensions = [];
  else if (editor.state.showAllDimensions) dimensions.push(...overviewDimensions(store.state));
  dimensionLayer.render(dimensions, editor.state.activeDimension, editor.state.view === 'top');
  scene.requestRender();
};

const rotationRing = new RotationRing(
  (angle) => {
    const { rotating } = editor.state;
    if (rotating?.kind !== 'furniture') return;
    store.update((project) => {
      const item = findFurniture(project, rotating.furnitureId);
      if (item) item.rotation = normalizeAngle(Math.round(angle));
    });
  },
  () => scene.requestRender(),
);
scene.attach(rotationRing.group);

const renderRotationRing = () => {
  const { rotating, view } = editor.state;
  const item =
    rotating?.kind === 'furniture' && view === 'top'
      ? findFurniture(store.state, rotating.furnitureId)
      : undefined;
  rotationRing.render(item);
  scene.requestRender();
};

const sceneKeyOf = (state: typeof editor.state) =>
  [state.focusedRoomId, state.planStyle, state.view === 'pov'].join('|');
let lastSceneKey = sceneKeyOf(editor.state);
let lastDimensionKey = '';
let lastRingKey = '';
const buildScene = (indoor: boolean) => {
  const { focusedRoomId, planStyle } = editor.state;
  scene.rebuild(store.state, focusedRoomId, (indoor ? INDOOR_PALETTES : PALETTES)[planStyle], indoor);
};
const rebuild = () => {
  buildScene(editor.state.view === 'pov');
  scene.highlight([editor.state.hovered, ...(editor.state.flagged ?? [])], editor.state.selected);
};

store.onChange((project) => {
  // Undo/redo or deletion can remove the selected element.
  const { selected, hovered, focusedRoomId } = editor.state;
  editor.set({
    selected: selected && targetExists(project, selected) ? selected : undefined,
    hovered: hovered && targetExists(project, hovered) ? hovered : undefined,
    focusedRoomId: project.rooms.some((r) => r.id === focusedRoomId) ? focusedRoomId : undefined,
  });
  rebuild();
  renderDimensions();
  renderRotationRing();
  errorConsole.update(validate(project));
});

editor.onChange((state) => {
  scene.setView(state.view);
  scene.rig.walker.setPersonHeight(state.personHeight);
  const sceneKey = sceneKeyOf(state);
  if (sceneKey !== lastSceneKey) {
    lastSceneKey = sceneKey;
    document.body.classList.toggle('architect', state.planStyle === 'architect');
    rebuild();
  } else {
    scene.highlight([state.hovered, ...(state.flagged ?? [])], state.selected);
  }
  // Re-render dimensions only when needed: rebuilding them would drop the focus of an edited value.
  const dimensionKey = [
    targetKey(state.linksOf),
    state.activeDimension,
    state.view,
    state.showAllDimensions,
  ].join('|');
  if (dimensionKey !== lastDimensionKey) {
    lastDimensionKey = dimensionKey;
    renderDimensions();
  }
  const ringKey = [targetKey(state.rotating), state.view].join('|');
  if (ringKey !== lastRingKey) {
    lastRingKey = ringKey;
    renderRotationRing();
  }
});

onModelLoaded(rebuild);
rebuild();
errorConsole.update(validate(store.state));
scene.fit(undefined, false);
