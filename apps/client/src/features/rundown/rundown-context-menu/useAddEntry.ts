import { useQueryClient } from '@tanstack/react-query';
import { MaybeString, OntimeEntry, Rundown, SupportedEntry } from 'ontime-types';
import { generateId } from 'ontime-utils';
import { useCallback } from 'react';

import { getRundownCacheKey } from '../../../common/api/constants';
import { useEntryActionsContext } from '../../../common/context/EntryActionsContext';
import { useRundownScope } from '../../../common/context/RundownScopeContext';
import type { EventOptions } from '../../../common/hooks/useEntryAction';
import { requestFieldFocus } from '../common/fieldFocus';
import { getInsertAnchor } from '../rundown.utils';

/** Adds an entry to the rundown of the scope and selects it, ready to type in it */
export function useAddEntry() {
  const queryClient = useQueryClient();
  const { rundownId, selectionStore } = useRundownScope();
  const { addEntry } = useEntryActionsContext();

  return useCallback(
    /**
     * the parent is only needed without an anchor, eg: in an empty group
     * a shortcut does not type in the entry, so that it can be repeated: Enter does
     */
    async (type: SupportedEntry, options?: EventOptions, parent: MaybeString = null, isTyping = true) => {
      const queryKey = getRundownCacheKey(rundownId);
      const readEntries = () => queryClient.getQueryData<Rundown>(queryKey)?.entries ?? {};
      const entries = readEntries();
      const id = generateId();

      // the entry shows before the server replies and is selected then,
      // a later selection would take the focus from what the user does next
      let isSelected = false;
      const selectOnceShown = () => {
        if (isSelected || !(id in readEntries())) return;
        isSelected = true;
        if (isTyping) requestFieldFocus(id, type === SupportedEntry.Delay ? 'duration' : 'title');
        selectionStore.getState().select(id);
      };
      const unsubscribe = queryClient.getQueryCache().subscribe(selectOnceShown);

      await addEntry({ id, type, ...(parent && type !== SupportedEntry.Group && { parent }) } as Partial<OntimeEntry>, {
        after: getInsertAnchor(type, options?.after, entries),
        before: getInsertAnchor(type, options?.before, entries),
      });
      unsubscribe();
      selectOnceShown();
      // the list can only scroll to a row it has rendered
      if (selectionStore.getState().cursor === id) selectionStore.getState().scrollToEntry(id);
    },
    [addEntry, queryClient, rundownId, selectionStore],
  );
}
