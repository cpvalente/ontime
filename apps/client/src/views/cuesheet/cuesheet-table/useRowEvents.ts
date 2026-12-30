import { EntryId } from 'ontime-types';
import { KeyboardEvent, MouseEvent, useCallback, useMemo } from 'react';

import { useRundownScope } from '../../../common/context/RundownScopeContext';
import { isMacOS } from '../../../common/utils/deviceUtils';
import type { TableMenu } from './cuesheet-table-menu/useTableMenu';

function getRowId(target: EventTarget | null): EntryId | undefined {
  if (!(target instanceof Element)) return undefined;
  return target.closest<HTMLElement>('tr[data-entry-id]')?.dataset.entryId;
}

/** The menu of the browser has what a field needs while typing, eg: paste and spelling, and what an image can do */
function wantsNativeMenu(target: EventTarget): boolean {
  if (!(target instanceof Element)) return true;
  if (target.closest('img, a')) return true;
  return target === document.activeElement && target.matches('input, textarea');
}

interface RowEventsOptions {
  menu: TableMenu;
  /** whether the entry of the cell the user is in becomes the selected one */
  canSelect: boolean;
  /** called with the entry the keyboard went to */
  onNavigate?: (entryId: EntryId) => void;
}

/**
 * What a row does from any of its cells: the user selects the entry by being in it, and a right click opens its menu.
 * The selection follows the pointer and the keys, not the focus, which also comes back when a menu or a modal closes
 */
export function useRowEvents({ menu, canSelect, onNavigate }: RowEventsOptions) {
  const { selectionStore } = useRundownScope();

  const select = useCallback(
    (entryId: EntryId | undefined) => {
      if (!canSelect || !entryId) return;
      const { cursor, selectedEvents, select: selectEntry } = selectionStore.getState();
      if (cursor === entryId && selectedEvents.size === 1) return;
      selectEntry(entryId);
    },
    [canSelect, selectionStore],
  );

  return useMemo(
    () => ({
      onMouseDown: (event: MouseEvent<HTMLElement>) => {
        const entryId = getRowId(event.target);
        if (!entryId) return;
        select(entryId);

        const opensMenu = event.button === 2 || (event.button === 0 && event.ctrlKey && isMacOS());
        // else the press opens the field below the menu
        if (opensMenu && !wantsNativeMenu(event.target) && menu.getOptions(entryId).length > 0) event.preventDefault();
      },

      onContextMenu: (event: MouseEvent<HTMLElement>) => {
        const entryId = getRowId(event.target);
        if (!entryId || wantsNativeMenu(event.target)) return;
        const cell = (event.target as Element).closest('td');
        if (!cell || menu.getOptions(entryId).length === 0) return;
        // saves what is being typed in another cell, before the menu acts on the entry
        cell.focus({ preventScroll: true });
        menu.open(event, entryId, cell);
      },

      /** runs after the table moved the focus */
      afterKeyDown: (event: KeyboardEvent<HTMLElement>) => {
        const entryId = getRowId(document.activeElement);
        if (!entryId || !event.currentTarget.contains(document.activeElement)) return;
        select(entryId);
        if (entryId !== getRowId(event.target)) onNavigate?.(entryId);
      },
    }),
    [menu, onNavigate, select],
  );
}
