import type { EntryId, Rundown } from 'ontime-types';
import { type RefObject, createContext, useContext } from 'react';

import type { EntryActions } from '../../../common/hooks/useEntryAction';
import type { RundownMetadataObject } from '../../../common/utils/rundownMetadata';
import type { Placement } from './rundownDnd.utils';

/** A rundown list which entries are dragged from and to */
export type DndSide = {
  scopeId: string;
  rundownId: string;
  isLoaded: boolean;
  entries: Rundown['entries'];
  metadata: RundownMetadataObject;
  entryActions: EntryActions;
  getIsCollapsed: (groupId: EntryId) => boolean;
  setCollapsed: (collapsed: boolean, groupId: EntryId) => void;
  /** Shows a move before the server has saved it, returns how to take it back */
  previewMove: (fromIndex: number, toIndex: number) => () => void;
};

/** Where the entry would be dropped, an empty rundown has no row */
export type VisibleDropTarget = { scopeId: string; rowId: EntryId | null; placement: Placement };

type RundownDndContextValue = {
  registerSide: (side: DndSide) => () => void;
  isDraggingRef: RefObject<boolean>;
  dropTarget: VisibleDropTarget | null;
};

export const RundownDndContext = createContext<RundownDndContextValue | null>(null);

export function useRundownDndContext() {
  const context = useContext(RundownDndContext);
  if (!context) {
    throw new Error('A rundown list must be inside a RundownDndArea');
  }
  return context;
}
