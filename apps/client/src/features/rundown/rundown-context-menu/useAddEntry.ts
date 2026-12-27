import { useQueryClient } from '@tanstack/react-query';
import { MaybeString, OntimeEntry, Rundown, SupportedEntry } from 'ontime-types';
import { generateId } from 'ontime-utils';
import { useCallback } from 'react';

import { getRundownCacheKey } from '../../../common/api/constants';
import { useEntryActionsContext } from '../../../common/context/EntryActionsContext';
import { useRundownScope } from '../../../common/context/RundownScopeContext';
import type { EventOptions } from '../../../common/hooks/useEntryAction';
import { requestFieldFocus } from '../common/fieldFocus';

/** Adds an entry to the rundown of the scope and selects it, ready to type its title */
export function useAddEntry() {
  const queryClient = useQueryClient();
  const { rundownId, selectionStore } = useRundownScope();
  const { addEntry } = useEntryActionsContext();

  return useCallback(
    /** the parent is only needed without an anchor, eg: in an empty group */
    async (type: SupportedEntry, options?: EventOptions, parent: MaybeString = null) => {
      const queryKey = getRundownCacheKey(rundownId);
      const readEntries = () => queryClient.getQueryData<Rundown>(queryKey)?.entries ?? {};
      const entries = readEntries();
      const id = generateId();

      // groups do not nest, a group goes beside the group of its anchor
      const outOfGroups = (anchorId: MaybeString = null) => {
        const anchor = anchorId ? entries[anchorId] : undefined;
        if (type !== SupportedEntry.Group || !anchor || !('parent' in anchor)) return anchorId ?? undefined;
        return anchor.parent ?? anchor.id;
      };

      // the entry shows before the server replies and is selected then,
      // a later selection would take the focus from what the user does next
      let isSelected = false;
      const selectOnceShown = () => {
        if (isSelected || !(id in readEntries())) return;
        isSelected = true;
        if (type !== SupportedEntry.Delay) requestFieldFocus(id, 'title');
        selectionStore.getState().select(id);
      };
      const unsubscribe = queryClient.getQueryCache().subscribe(selectOnceShown);

      await addEntry({ id, type, ...(parent && { parent }) } as Partial<OntimeEntry>, {
        after: outOfGroups(options?.after),
        before: outOfGroups(options?.before),
      });
      unsubscribe();
      selectOnceShown();
      // the list can only scroll to a row it has rendered
      if (selectionStore.getState().cursor === id) selectionStore.getState().scrollToEntry(id);
    },
    [addEntry, queryClient, rundownId, selectionStore],
  );
}
