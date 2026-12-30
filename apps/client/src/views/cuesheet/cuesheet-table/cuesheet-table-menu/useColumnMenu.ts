import { MouseEvent, useCallback } from 'react';

import { useRundownScope } from '../../../../common/context/RundownScopeContext';
import { getMenuPosition } from '../../../../common/hooks/useContextMenu';
import { useContextMenuStore } from '../../../../features/rundown/rundown-context-menu/RundownContextMenu';
import type { CuesheetColumn, CuesheetHeaderCell } from '../cuesheetTable.features';
import { getColumnMenu, getTableOptions, moveColumn } from './columnMenu.utils';

/** The menus of the header. They only change the layout in this browser, so everyone has them in both modes */
export function useColumnMenu() {
  const { scopeId } = useRundownScope();
  const setContextMenu = useContextMenuStore((state) => state.setContextMenu);

  const openColumnMenu = useCallback(
    (event: MouseEvent<HTMLElement>, { column, table }: CuesheetHeaderCell, opener: HTMLElement) => {
      event.preventDefault();

      const columns = table.getAllLeafColumns();
      const order = columns.map(({ id }) => id);
      const visible = table.getVisibleLeafColumns().map(({ id }) => id);
      const getMove = (step: 1 | -1) => {
        const newOrder = moveColumn(order, visible, column.id, step);
        return newOrder && (() => table.setColumnOrder(newOrder));
      };

      const options = getColumnMenu(String(column.columnDef.header), {
        moveLeft: getMove(-1),
        moveRight: getMove(1),
        resetWidth: column.getSize() === column.columnDef.size ? null : () => column.resetSize(),
        hide: visible.length > 1 ? () => column.toggleVisibility(false) : null,
      });
      setContextMenu(
        getMenuPosition(event, opener),
        [...options, { type: 'divider' }, ...getTableOptions(columns)],
        scopeId,
        opener,
      );
    },
    [scopeId, setContextMenu],
  );

  const openTableMenu = (event: MouseEvent<HTMLElement>, columns: CuesheetColumn[]) => {
    event.preventDefault();
    setContextMenu(getMenuPosition(event), getTableOptions(columns), scopeId, event.currentTarget);
  };

  return { openColumnMenu, openTableMenu };
}
