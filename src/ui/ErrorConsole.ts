import { el } from '../utils/dom';
import type { Issue } from '../validation/validate';

const ICONS = { error: '●', warning: '▲' } as const;

/** Bottom-left console listing validation issues. Clicking one calls `onSelect`. */
export function createErrorConsole(onSelect: (issue: Issue) => void) {
  const title = el('span');
  const toggle = el('span', { className: 'console-toggle' });
  const list = el('ul', { className: 'issue-list' });
  const header = el('header', {}, title, toggle);
  const root = el('section', { className: 'error-console panel' }, header, list);
  let collapsed = false;
  header.onclick = () => {
    collapsed = !collapsed;
    root.classList.toggle('collapsed', collapsed);
    toggle.textContent = collapsed ? '▸' : '▾';
  };
  toggle.textContent = '▾';

  return {
    root,
    update(issues: Issue[]) {
      const errors = issues.filter((i) => i.severity === 'error').length;
      const warnings = issues.length - errors;
      title.textContent = `Issues · ${errors} error${errors === 1 ? '' : 's'}, ${warnings} warning${warnings === 1 ? '' : 's'}`;
      root.classList.toggle('has-errors', errors > 0);
      list.replaceChildren(
        ...issues.map((issue) =>
          el(
            'li',
            { className: issue.severity, onclick: () => onSelect(issue) },
            el('span', { className: 'issue-icon', textContent: ICONS[issue.severity] }),
            el('span', { textContent: issue.message }),
          ),
        ),
      );
      if (issues.length === 0) list.append(el('li', { className: 'empty', textContent: 'No issues found' }));
    },
  };
}
