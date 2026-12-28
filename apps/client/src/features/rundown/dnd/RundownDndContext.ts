import type { EntryId, Rundown } from 'ontime-types';
import { type RefObject, createContext, useContext } from 'react';

import type { EntryActions } from '../../../common/hooks/useEntryAction';
import type { RundownMetadataObject } from '../../../common/utils/rundownMetadata';
import type { DropTarget } from './rundownDnd.utils';

/** A rundown list which entries are dragged from and to */
export type DndSide = {
  scopeId: string;
  rundownId: string;
  entries: Rundown['entries'];
  metadata: RundownMetadataObject;
  entryActions: EntryActions;
  getIsCollapsed: (groupId: EntryId) => boolean;
  setCollapsed: (collapsed: boolean, groupId: EntryId) => void;
  /** Shows a move before the server has saved it, returns how to take it back */
  previewMove: (fromIndex: number, toIndex: number) => () => void;
};

type RundownDndContextValue = {
  registerSide: (side: DndSide) => () => void;
  isDraggingRef: RefObject<boolean>;
  /** where the entry would go now, null when nothing would happen */
  dropTarget: DropTarget | null;
  isCloning: boolean;
};

export const RundownDndContext = createContext<RundownDndContextValue | null>(null);

export function useRundownDndContext() {
  const context = useContext(RundownDndContext);
  if (!context) {
    throw new Error('A rundown list must be inside a RundownDndArea');
  }
  return context;
}
