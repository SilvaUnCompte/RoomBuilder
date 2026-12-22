import type { EditMode, EditorState, ViewMode } from '../model/EditorState';
import type { PlanStyle } from '../utils/colors';
import { el } from '../utils/dom';
import { toggleHelp } from './HelpOverlay';

interface ToolbarActions {
  fitAll(): void;
}

/** Top-left controls: view switch, mode switch, dimensions toggle, recenter. */
export function createToolbar(editor: EditorState, actions: ToolbarActions): HTMLElement {
  const views: [ViewMode, string][] = [
    ['top', 'Map'],
    ['iso', '40°'],
    ['pov', 'POV'],
  ];
  const modes: [EditMode, string][] = [
    ['room', 'Rooms'],
    ['furniture', 'Furniture'],
  ];

  const styles: [PlanStyle, string][] = [
    ['color', 'Color'],
    ['architect', 'Architect'],
  ];

  const viewSwitch = segmented(views, (view) => editor.setView(view), 'Switch view (V)');
  const styleSwitch = segmented(styles, (planStyle) => editor.set({ planStyle }), 'Plan style');
  const modeSwitch = segmented(modes, (mode) => editor.setMode(mode), 'Edit mode');
  const dimensionsButton = el('button', {
    className: 'tool-button',
    textContent: 'Show dimensions',
    onclick: () => editor.set({ showAllDimensions: !editor.state.showAllDimensions }),
  });
  const fitButton = el('button', {
    className: 'tool-button',
    textContent: 'Recenter',
    onclick: actions.fitAll,
  });

  const sync = () => {
    viewSwitch.update(editor.state.view);
    styleSwitch.update(editor.state.planStyle);
    modeSwitch.update(editor.state.mode);
    dimensionsButton.classList.toggle('active', editor.state.showAllDimensions);
  };
  editor.onChange(sync);
  sync();

  return el(
    'div',
    { className: 'toolbar panel' },
    viewSwitch.root,
    styleSwitch.root,
    modeSwitch.root,
    dimensionsButton,
    fitButton,
    el('button', { className: 'tool-button', textContent: 'Shortcuts (?)', onclick: toggleHelp }),
  );
}

function segmented<T extends string>(options: [T, string][], onSelect: (value: T) => void, title: string) {
  const buttons = options.map(([value, text]) =>
    el('button', { textContent: text, dataset: { value }, onclick: () => onSelect(value) }),
  );
  return {
    root: el('div', { className: 'segmented', title }, ...buttons),
    update(current: T) {
      for (const button of buttons) button.classList.toggle('active', button.dataset.value === current);
    },
  };
}
