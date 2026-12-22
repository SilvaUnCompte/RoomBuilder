import { el } from '../utils/dom';

interface NumberOptions {
  min?: number;
  step?: number;
  unit?: string;
}

function field(label: string, input: HTMLElement, unit?: string): HTMLElement {
  return el(
    'label',
    { className: 'field' },
    el('span', { className: 'field-label', textContent: label }),
    input,
    unit ? el('span', { className: 'field-unit', textContent: unit }) : null,
  );
}

/** Numeric input committing on Enter / blur. Invalid values are reverted. */
export function numberField(
  label: string,
  value: number,
  onCommit: (value: number) => void,
  { min, step = 1, unit = 'cm' }: NumberOptions = {},
): HTMLElement {
  const input = el('input', {
    type: 'number',
    value: String(Math.round(value * 10) / 10),
    step: String(step),
  });
  if (min !== undefined) input.min = String(min);
  input.addEventListener('change', () => {
    const parsed = Number(input.value);
    if (input.value === '' || Number.isNaN(parsed) || (min !== undefined && parsed < min)) {
      input.value = String(value);
      return;
    }
    onCommit(parsed);
  });
  return field(label, input, unit);
}

interface RangeOptions {
  min: number;
  max: number;
  format: (value: number) => string;
}

/** Slider with its current value next to the label, committing while it moves. */
export function rangeField(
  label: string,
  value: number,
  onInput: (value: number) => void,
  { min, max, format }: RangeOptions,
): HTMLElement {
  const input = el('input', { type: 'range', min: String(min), max: String(max), value: String(value) });
  const output = el('output', { className: 'field-value', textContent: format(value) });
  input.addEventListener('input', () => {
    output.textContent = format(input.valueAsNumber);
    onInput(input.valueAsNumber);
  });
  // Gives the arrow keys back to the view once the slider is dropped.
  input.addEventListener('pointerup', () => input.blur());
  const root = field(label, input);
  root.append(output);
  return root;
}

export function textField(label: string, value: string, onCommit: (value: string) => void): HTMLElement {
  const input = el('input', { type: 'text', value });
  input.addEventListener('change', () => {
    const trimmed = input.value.trim();
    if (trimmed) onCommit(trimmed);
    else input.value = value;
  });
  return field(label, input);
}

export function colorField(label: string, value: string, onCommit: (value: string) => void): HTMLElement {
  const input = el('input', { type: 'color', value });
  input.addEventListener('change', () => onCommit(input.value));
  return field(label, input);
}

export function choiceField<T extends string>(
  label: string,
  value: T,
  options: [T, string][],
  onCommit: (value: T) => void,
): HTMLElement {
  const buttons = options.map(([option, text]) =>
    el('button', {
      type: 'button',
      textContent: text,
      className: option === value ? 'active' : '',
      onclick: () => option !== value && onCommit(option),
    }),
  );
  return field(label, el('div', { className: 'segmented' }, ...buttons));
}

/** Compact inline checkbox, fits in a row of buttons. */
export function toggleField(label: string, value: boolean, onCommit: (value: boolean) => void): HTMLElement {
  const input = el('input', { type: 'checkbox', checked: value });
  input.addEventListener('change', () => onCommit(input.checked));
  return el('label', { className: 'toggle-field' }, input, label);
}

export function actionRow(
  ...actions: { text: string; onClick: () => void; danger?: boolean }[]
): HTMLElement {
  return el(
    'div',
    { className: 'card-actions' },
    ...actions.map((a) =>
      el('button', {
        type: 'button',
        className: a.danger ? 'tool-button danger' : 'tool-button',
        textContent: a.text,
        onclick: a.onClick,
      }),
    ),
  );
}
