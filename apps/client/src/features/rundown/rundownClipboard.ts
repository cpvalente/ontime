import { EntryId, SupportedEntry } from 'ontime-types';

import type { RundownScopeValue } from '../../common/context/RundownScopeContext';
import type { EntryActions } from '../../common/hooks/useEntryAction';
import { useEntryCopy } from '../../common/stores/entryCopyStore';

type Scope = Pick<RundownScopeValue, 'rundownId' | 'selectionStore'>;
type ClipboardActions = Pick<EntryActions, 'getEntryById' | 'pasteEntries' | 'reorderEntry'>;

/**
 * Pastes the clipboard beside an entry of the given scope, a copy without one goes to the end
 * The first entry of the rundown is where a cut lands without an entry to go beside
 */
export async function pasteClipboard(
  atId: EntryId | null,
  { rundownId, selectionStore }: Scope,
  { getEntryById, pasteEntries, reorderEntry }: ClipboardActions,
  { above = false, firstId }: { above?: boolean; firstId?: EntryId } = {},
) {
  const { entryCopyIds, entryCopyRundownId, entryCopyMode, setEntryCopyIds } = useEntryCopy.getState();
  if (entryCopyIds.length === 0 || entryCopyRundownId === null) {
    return;
  }

  // a move stays within its rundown, elsewhere a cut pastes as a copy
  if (entryCopyMode === 'cut' && entryCopyRundownId === rundownId) {
    const [cutId] = entryCopyIds;
    const elementToMove = getEntryById(cutId);
    if (!elementToMove) {
      return;
    }

    const refElement = atId ? getEntryById(atId) : undefined;
    const parentId = refElement && 'parent' in refElement ? refElement.parent : null;
    // groups do not nest
    const destinationId = (elementToMove.type === SupportedEntry.Group && parentId) || atId || firstId;
    if (!destinationId || destinationId === cutId) {
      return;
    }
    reorderEntry(cutId, destinationId, above || !atId ? 'before' : 'after')
      .then(() => setEntryCopyIds([], null))
      .catch(() => {});
    return;
  }

  const { cursor } = selectionStore.getState();
  const pastedIds = await pasteEntries({
    fromRundownId: entryCopyRundownId,
    ids: entryCopyIds,
    after: above ? undefined : (atId ?? undefined),
    before: above ? (atId ?? undefined) : undefined,
  });
  // the next paste follows this one, unless the user moved on while it was on its way
  const lastId = pastedIds.at(-1);
  if (lastId && selectionStore.getState().cursor === cursor) {
    selectionStore.getState().selectAndReveal(lastId);
  }
}
