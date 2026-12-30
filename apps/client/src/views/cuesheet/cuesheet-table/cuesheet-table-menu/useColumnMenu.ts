import { MouseEvent, useCallback } from 'react';

import { useRundownScope } from '../../../../common/context/RundownScopeContext';
import { getMenuPosition } from '../../../../common/hooks/useContextMenu';
import { useContextMenuStore } from '../../../../features/rundown/rundown-context-menu/RundownContextMenu';
import type { CuesheetHeaderCell } from '../cuesheetTable.features';
import { getColumnMenu, moveColumn } from './columnMenu.utils';

/** Opens the menu of a column. It only changes the layout in this browser, so everyone has it in both modes */
export function useColumnMenu() {
  const { scopeId } = useRundownScope();
  const setContextMenu = useContextMenuStore((state) => state.setContextMenu);

  return useCallback(
    (event: MouseEvent<HTMLElement>, { column, table }: CuesheetHeaderCell, opener: HTMLElement) => {
      event.preventDefault();

      const order = table.getAllLeafColumns().map(({ id }) => id);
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
      setContextMenu(getMenuPosition(event, opener), options, scopeId, opener);
    },
    [scopeId, setContextMenu],
  );
}
