import { EntryId, SupportedEntry } from 'ontime-types';
import { IoClipboardOutline, IoCopyOutline } from 'react-icons/io5';

import type { DropdownMenuOption } from '../../common/components/dropdown-menu/DropdownMenu';
import type { RundownScopeValue } from '../../common/context/RundownScopeContext';
import type { EntryActions } from '../../common/hooks/useEntryAction';
import { useEntryCopy } from '../../common/stores/entryCopyStore';
import { deviceMod } from '../../common/utils/deviceUtils';

type Scope = Pick<RundownScopeValue, 'rundownId' | 'selectionStore'>;
type ClipboardActions = Pick<EntryActions, 'getEntryById' | 'moveEntries' | 'pasteEntries' | 'reorderEntry'>;

/**
 * Pastes the clipboard beside an entry of the given scope, a copy without one goes to the end
 * The first entry of the rundown is where a cut lands without an entry to go beside
 */
export async function pasteClipboard(
  atId: EntryId | null,
  { rundownId, selectionStore }: Scope,
  { getEntryById, moveEntries, pasteEntries, reorderEntry }: ClipboardActions,
  { above = false, firstId }: { above?: boolean; firstId?: EntryId } = {},
) {
  const { entryCopyIds, entryCopyRundownId, entryCopyMode, setEntryCopyIds } = useEntryCopy.getState();
  if (entryCopyIds.length === 0 || entryCopyRundownId === null) {
    return;
  }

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
  const isMove = entryCopyMode === 'cut';
  const pastedIds = await (isMove ? moveEntries : pasteEntries)({
    fromRundownId: entryCopyRundownId,
    ids: entryCopyIds,
    after: above ? undefined : (atId ?? undefined),
    before: above ? (atId ?? undefined) : undefined,
  });
  // what was moved is gone from where it was cut, a failed move can be tried again
  if (isMove && pastedIds.length > 0) setEntryCopyIds([], null);
  // the next paste follows this one, unless the user moved on while it was on its way
  const lastId = pastedIds.at(-1);
  if (lastId && selectionStore.getState().cursor === cursor) {
    selectionStore.getState().selectAndReveal(lastId);
  }
}

/** Copy and Paste for the context menu of an entry, built when the menu opens so rows hold no subscription */
export function clipboardOptions(
  entryId: EntryId,
  scope: Scope,
  actions: ClipboardActions,
  copyIds: EntryId[] = [entryId],
): DropdownMenuOption[] {
  const { entryCopyIds, setEntryCopyIds } = useEntryCopy.getState();
  return [
    {
      type: 'item',
      label: 'Copy',
      icon: IoCopyOutline,
      shortcut: `${deviceMod}+C`,
      onClick: () => setEntryCopyIds(copyIds, scope.rundownId),
    },
    {
      type: 'item',
      label: 'Paste',
      icon: IoClipboardOutline,
      shortcut: `${deviceMod}+V`,
      onClick: () => pasteClipboard(entryId, scope, actions),
      disabled: entryCopyIds.length === 0,
    },
  ];
}
