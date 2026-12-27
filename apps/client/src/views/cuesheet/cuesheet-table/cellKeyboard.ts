import type { KeyboardEvent } from 'react';

import type { CuesheetColumn } from './cuesheetTable.features';

const fieldSelector = 'input, textarea';
const editorSelector = `${fieldSelector}, button, [tabindex]`;

/**
 * Tab moves between the cells which can be edited without opening them, leaving a field saves it.
 * On a cell, typing replaces its value and F2 opens it as Enter does.
 * @returns whether the key was handled
 */
export function handleCellKeys(event: KeyboardEvent<HTMLElement>, visibleColumns: CuesheetColumn[]): boolean {
  if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return false;
  // menus and dialogs of a cell are not inside the table
  if (!(event.target instanceof HTMLElement) || !event.currentTarget.contains(event.target)) return false;
  const cell = event.target.closest('td');
  if (!cell) return false;

  if (event.key === 'Tab') {
    // a cell can have more than one control, eg: an image which can be opened or deleted
    const controls = Array.from(cell.querySelectorAll('button'));
    const index = controls.findIndex((control) => control === event.target);
    if (index !== -1 && controls[index + (event.shiftKey ? -1 : 1)]) return false;

    const nextCell = findEditableCell(cell, event.shiftKey ? -1 : 1, visibleColumns);
    // at the ends of the table Tab goes on to the rest of the page
    if (!nextCell) return false;
    event.preventDefault();
    nextCell.focus();
    // the focus alone leaves a cell which is partly in view where it is
    nextCell.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return true;
  }

  if (event.target !== cell) return false;

  if (event.key === 'F2') {
    cell.querySelector<HTMLElement>(editorSelector)?.focus();
    return true;
  }

  // the space bar scrolls the page
  if (event.key.length === 1 && event.key !== ' ') {
    // a time turns into a field once it has the focus
    cell.querySelector<HTMLElement>(`${fieldSelector}, [data-opens-field]`)?.focus();
    const field = cell.querySelector<HTMLInputElement | HTMLTextAreaElement>(fieldSelector);
    // the key itself is typed in the field, over its text
    field?.focus();
    field?.select();
    return field !== null;
  }

  return false;
}

/** The closest cell in reading order which the user can edit */
function findEditableCell(
  cell: HTMLTableCellElement,
  step: 1 | -1,
  visibleColumns: CuesheetColumn[],
): HTMLTableCellElement | null {
  let row = cell.parentElement;
  let index = cell.cellIndex + step;
  while (row) {
    for (; index >= 0 && index < row.children.length; index += step) {
      const candidate = row.children[index];
      // the options and the index of an entry come before its columns
      const column = visibleColumns[index - (row.children.length - visibleColumns.length)];
      if (
        candidate instanceof HTMLTableCellElement &&
        column?.columnDef.meta?.canWrite &&
        candidate.querySelector(editorSelector)
      ) {
        return candidate;
      }
    }
    row = (step === 1 ? row.nextElementSibling : row.previousElementSibling) as HTMLElement | null;
    index = step === 1 ? 0 : (row?.children.length ?? 0) - 1;
  }
  return null;
}
