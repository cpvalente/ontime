import { EntryId } from 'ontime-types';
import { createContext, useCallback, useContext } from 'react';
import { IoOptions } from 'react-icons/io5';

import type { DropdownMenuOption } from '../../../common/components/dropdown-menu/DropdownMenu';
import { useRundownScope } from '../../../common/context/RundownScopeContext';
import { useEditModal } from '../../../views/cuesheet/cuesheet-edit-modal/useEditModal';

/** Whether rows edit in the entry edit modal, for a rundown shown without its side editor */
export const EditInModalContext = createContext(false);

/** Opens an entry of this scope in the edit modal, null where the side editor does the editing */
export function useEditInModal(): ((entryId: EntryId) => void) | null {
  const editInModal = useContext(EditInModalContext);
  const { rundownId, scopeId } = useRundownScope();
  const setEditableEntry = useEditModal((state) => state.setEditableEntry);
  const open = useCallback(
    (entryId: EntryId) => setEditableEntry(entryId, rundownId, scopeId),
    [setEditableEntry, rundownId, scopeId],
  );
  return editInModal ? open : null;
}

/** The context menu items which open an entry in the edit modal, none where the side editor does the editing */
export function editInModalOptions(editInModal: ((entryId: EntryId) => void) | null, entryId: EntryId) {
  if (!editInModal) return [];
  const options: DropdownMenuOption[] = [
    { type: 'item', label: 'Edit...', icon: IoOptions, onClick: () => editInModal(entryId) },
    { type: 'divider' },
  ];
  return options;
}
