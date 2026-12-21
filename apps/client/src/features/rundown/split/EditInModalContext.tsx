import { EntryId } from 'ontime-types';
import { createContext } from 'react';
import { IoOptions } from 'react-icons/io5';

import type { DropdownMenuOption } from '../../../common/components/dropdown-menu/DropdownMenu';
import { useEditModal } from '../../../views/cuesheet/cuesheet-edit-modal/useEditModal';

/** Whether rows edit in the entry edit modal, for a rundown shown without its side editor */
export const EditInModalContext = createContext(false);

export function editInModalOptions(
  isEditInModal: boolean,
  entryId: EntryId,
  scope: { rundownId: string; scopeId: string },
): DropdownMenuOption[] {
  if (!isEditInModal) return [];
  return [
    {
      type: 'item',
      label: 'Edit...',
      icon: IoOptions,
      // read on click, so rows hold no subscription for it
      onClick: () => useEditModal.getState().setEditableEntry(entryId, scope.rundownId, scope.scopeId),
    },
    { type: 'divider' },
  ];
}
