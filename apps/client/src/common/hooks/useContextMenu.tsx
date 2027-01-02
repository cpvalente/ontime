import { MouseEvent, useCallback } from 'react';

import { useContextMenuStore } from '../../features/rundown/rundown-context-menu/RundownContextMenu';
import { DropdownMenuOption } from '../components/dropdown-menu/DropdownMenu';
import { useRundownScope } from '../context/RundownScopeContext';

type ContextMenuOptions = () => DropdownMenuOption[];

/** A menu opened from the keyboard has no pointer, it goes below the element which opened it */
export function getMenuPosition({ pageX, pageY, currentTarget }: MouseEvent<HTMLElement>, opener = currentTarget) {
  if (pageX !== 0 || pageY !== 0) return { x: pageX, y: pageY };
  const { left, bottom } = opener.getBoundingClientRect();
  return { x: left, y: bottom };
}

export const useContextMenu = <T extends HTMLElement>(options: ContextMenuOptions) => {
  const setContextMenu = useContextMenuStore((state) => state.setContextMenu);
  const { scopeId } = useRundownScope();

  const localCreateContextMenu = useCallback(
    (contextMenuEvent: MouseEvent<T, globalThis.MouseEvent>) => {
      // prevent browser default context menu from showing up
      contextMenuEvent.preventDefault();

      return setContextMenu(getMenuPosition(contextMenuEvent), options(), scopeId);
    },
    [options, setContextMenu, scopeId],
  );

  return [localCreateContextMenu];
};
