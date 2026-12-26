import { type EntryId, type OntimeEntry, type Rundown, SupportedEntry } from 'ontime-types';
import { getNextGroupNormal, getNextNormal, getPreviousGroupNormal, getPreviousNormal } from 'ontime-utils';
import { useCallback } from 'react';

import { useRundownScope } from '../../../common/context/RundownScopeContext';
import type { EntryActions } from '../../../common/hooks/useEntryAction';
import { getSelectionIndex } from '../../../common/stores/eventSelectionStore';
import { pasteClipboard } from '../rundownClipboard';
import { SelectionMode } from '../useEventSelection';

const PAGE_SIZE = 5;

interface UseRundownCommandsOptions {
  entries: Rundown['entries'];
  flatOrder: EntryId[];
  entryActions: EntryActions;
  selectEntry: (selection: { id: EntryId; selectMode: SelectionMode; index: number }) => void;
  handleCollapseGroup: (collapsed: boolean, groupId: EntryId) => void;
}

/**
 * Common operations for the rundown lists
 */
export function useRundownCommands({
  entries,
  flatOrder,
  entryActions,
  selectEntry: applySelection,
  handleCollapseGroup,
}: UseRundownCommandsOptions) {
  const { rundownId, selectionStore } = useRundownScope();
  const { addEntry, clone, deleteEntry, move } = entryActions;

  // positions found in the flat order count every entry, the selection counts events only
  const selectById = useCallback(
    (id: EntryId) => {
      applySelection({ id, selectMode: 'click', index: getSelectionIndex(entries, flatOrder, id) });
    },
    [entries, flatOrder, applySelection],
  );

  const deleteAtCursor = useCallback(
    (cursor: string | null) => {
      if (!cursor) return null;
      const { entry } = getPreviousNormal(entries, flatOrder, cursor);
      deleteEntry([cursor]);
      if (entry) {
        selectById(entry.id);
        return entry.id;
      }
      return null;
    },
    [entries, flatOrder, deleteEntry, selectById],
  );

  const insertCopyAtId = useCallback(
    (atId: EntryId | null, above = false) => {
      // beside the whole selection, the cursor stays on its first entry
      const selected = selectionStore.getState().getCopyIds();
      const besideId = (above ? selected.at(0) : selected.at(-1)) ?? atId;
      return pasteClipboard(besideId, { rundownId, selectionStore }, entryActions, { above, firstId: flatOrder[0] });
    },
    [entryActions, flatOrder, rundownId, selectionStore],
  );

  /**
   * Add a new item referring to an existing one
   */
  const insertAtId = useCallback(
    (patch: Partial<OntimeEntry> & { type: SupportedEntry }, id: EntryId | null, above = false) => {
      addEntry(patch, {
        after: id && !above ? id : undefined,
        before: id && above ? id : undefined,
      });
    },
    [addEntry],
  );

  const selectGroup = useCallback(
    (cursor: EntryId | null, direction: 'up' | 'down') => {
      if (flatOrder.length < 1) {
        return null;
      }
      const selected =
        direction === 'up'
          ? getPreviousGroupNormal(entries, flatOrder, cursor)
          : getNextGroupNormal(entries, flatOrder, cursor);

      if (selected.entry) {
        selectById(selected.entry.id);
        return selected.entry.id;
      }
      return null;
    },
    [flatOrder, entries, selectById],
  );

  const selectEntry = useCallback(
    (cursor: EntryId | null, direction: 'up' | 'down') => {
      if (flatOrder.length < 1) {
        return null;
      }

      const selected =
        direction === 'up' ? getPreviousNormal(entries, flatOrder, cursor) : getNextNormal(entries, flatOrder, cursor);

      if (selected.entry) {
        selectById(selected.entry.id);
        return selected.entry.id;
      }
      return null;
    },
    [flatOrder, entries, selectById],
  );

  const moveEntry = useCallback(
    async (cursor: EntryId | null, direction: 'up' | 'down') => {
      if (cursor == null) {
        return;
      }

      const movedIntoGroupId = await move(cursor, direction);
      // if we are moving into a group, we need to make sure it is expanded
      if (movedIntoGroupId) {
        handleCollapseGroup(false, movedIntoGroupId);
      }
    },
    [handleCollapseGroup, move],
  );

  const cloneEntry = useCallback(
    (cursor: EntryId | null) => {
      if (!cursor) {
        return;
      }
      clone(cursor, { after: cursor });
    },
    [clone],
  );

  const selectEdge = useCallback(
    (direction: 'top' | 'bottom') => {
      if (flatOrder.length < 1) {
        return null;
      }

      const index = direction === 'top' ? 0 : flatOrder.length - 1;
      const selectedId = flatOrder[index];
      if (!selectedId) return null;

      selectById(selectedId);
      return selectedId;
    },
    [flatOrder, selectById],
  );

  const selectPage = useCallback(
    (cursor: EntryId | null, direction: 'up' | 'down') => {
      if (flatOrder.length < 1) {
        return null;
      }

      let currentIndex = cursor ? flatOrder.indexOf(cursor) : -1;
      if (currentIndex === -1) {
        currentIndex = direction === 'down' ? -1 : flatOrder.length;
      }

      let targetIndex = currentIndex;
      let lastValidIndex: number | null = null;
      for (let step = 0; step < PAGE_SIZE; step += 1) {
        targetIndex = direction === 'down' ? targetIndex + 1 : targetIndex - 1;
        if (targetIndex < 0 || targetIndex >= flatOrder.length) {
          break;
        }
        lastValidIndex = targetIndex;
      }

      if (lastValidIndex === null) {
        return null;
      }

      const selectedId = flatOrder[lastValidIndex];
      if (!selectedId) return null;

      selectById(selectedId);
      return selectedId;
    },
    [flatOrder, selectById],
  );

  return {
    cloneEntry,
    deleteAtCursor,
    insertCopyAtId,
    insertAtId,
    selectGroup,
    selectEntry,
    moveEntry,
    selectEdge,
    selectPage,
  };
}
