import { arrayMove } from '@dnd-kit/sortable';

import type { DropdownMenuOption } from '../../../../common/components/dropdown-menu/DropdownMenu';
import type { CuesheetColumn } from '../cuesheetTable.features';

/**
 * Moves a column past the next one on screen, columns which are hidden keep their place
 * @returns the new order, null at the edge of the table
 */
export function moveColumn(order: string[], visible: string[], id: string, step: 1 | -1): string[] | null {
  const neighbour = visible[visible.indexOf(id) + step];
  if (neighbour === undefined) return null;
  return arrayMove(order, order.indexOf(id), order.indexOf(neighbour));
}

/** An action is null where it would change nothing */
interface ColumnMenuActions {
  moveLeft: (() => void) | null;
  moveRight: (() => void) | null;
  resetWidth: (() => void) | null;
  hide: (() => void) | null;
}

export function getColumnMenu(label: string, actions: ColumnMenuActions): DropdownMenuOption[] {
  const item = (itemLabel: string, action: (() => void) | null): DropdownMenuOption => ({
    type: 'item',
    label: itemLabel,
    disabled: action === null,
    onClick: () => action?.(),
  });

  return [
    { type: 'header', label },
    item('Move left', actions.moveLeft),
    item('Move right', actions.moveRight),
    item('Reset width', actions.resetWidth),
    { type: 'divider' },
    item('Hide column', actions.hide),
  ];
}

/** What is about the whole table, it follows the options of a column and is the menu of the index */
export function getTableOptions(columns: CuesheetColumn[]): DropdownMenuOption[] {
  const table = columns[0]?.table;
  const meta = table?.options.meta;
  if (!meta) return [];

  return [
    {
      type: 'submenu',
      label: 'Columns',
      items: [
        ...columns.map((column): DropdownMenuOption => ({
          type: 'checkbox',
          label: String(column.columnDef.header),
          checked: column.getIsVisible(),
          onChange: (checked) => column.toggleVisibility(checked),
        })),
        { type: 'divider' },
        { type: 'item', label: 'Show all columns', onClick: () => table.toggleAllColumnsVisible(true) },
      ],
    },
    { type: 'checkbox', label: 'Hide seconds', checked: meta.options.hideTableSeconds, onChange: meta.setHideSeconds },
    { type: 'item', label: 'Reset layout', onClick: meta.resetLayout },
  ];
}
