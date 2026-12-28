import { EntryId } from 'ontime-types';
import { useCallback } from 'react';

import { useEntryActionsContext } from '../../../common/context/EntryActionsContext';
import { useRundownScope } from '../../../common/context/RundownScopeContext';
import { useEntryCopy } from '../../../common/stores/entryCopyStore';
import { pasteClipboard } from '../rundownClipboard';
import { useEditInModal } from '../useEditEntry';
import type { EntryMenuActions } from './entryMenu.utils';

type SharedEntryMenuActions = Omit<EntryMenuActions, 'list' | 'insert' | 'move'>;

export function useEntryMenuActions() {
  const { rundownId, selectionStore } = useRundownScope();
  const entryActions = useEntryActionsContext();
  const editInModal = useEditInModal();

  return useCallback(
    (entryId: EntryId): SharedEntryMenuActions => {
      const { entryCopyIds, setEntryCopyIds } = useEntryCopy.getState();

      return {
        edit: () => editInModal(entryId),
        update: (patch) => entryActions.updateEntry({ id: entryId, ...patch }),
        matchGroupDuration: () => entryActions.matchGroupDuration(entryId),
        clone: () => entryActions.clone(entryId, { after: entryId }),
        copy: () => setEntryCopyIds([entryId], rundownId),
        cut: () => setEntryCopyIds([entryId], rundownId, 'cut'),
        paste:
          entryCopyIds.length > 0 ? () => pasteClipboard(entryId, { rundownId, selectionStore }, entryActions) : null,
        ungroup: () => entryActions.ungroup(entryId),
        makePermanent: () => entryActions.applyDelay(entryId),
        remove: () => {
          entryActions.deleteEntry([entryId]);
          selectionStore.getState().unselect(entryId);
        },
      };
    },
    [editInModal, entryActions, rundownId, selectionStore],
  );
}
