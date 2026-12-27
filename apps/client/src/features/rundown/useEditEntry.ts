import { EntryId } from 'ontime-types';
import { useCallback } from 'react';

import { useRundownScope } from '../../common/context/RundownScopeContext';
import { AppMode } from '../../ontimeConfig';
import { useEditModal } from '../../views/cuesheet/cuesheet-edit-modal/useEditModal';
import { useSidePanel } from '../../views/editor/useSidePanel';
import { useSplitRundown } from '../../views/editor/useSplitRundown';
import { useEditorFollowMode } from './useEditorFollowMode';
import { useEventSelection } from './useEventSelection';
import { useSelectAndRevealEntry } from './useSelectAndRevealEntry';

/** Selects an entry and opens its editor in a modal, over the mode the user is in */
export function useEditInModal() {
  const { rundownId, scopeId } = useRundownScope();
  const setEditableEntry = useEditModal((state) => state.setEditableEntry);
  const selectEntry = useEventSelection((state) => state.setSelectedEvents);

  return useCallback(
    (id: EntryId, index: number) => {
      // does not scroll to it, which would stop Run from following the live event
      selectEntry({ id, index, selectMode: 'click' });
      setEditableEntry(id, rundownId, scopeId);
    },
    [rundownId, scopeId, selectEntry, setEditableEntry],
  );
}

/**
 * Opens an entry for editing: at the side in Edit,
 * in a modal where the side shows something else, in Run or beside a split
 */
export function useEditEntry() {
  const { editorMode } = useEditorFollowMode();
  const { hasSplit } = useSplitRundown();
  const { open: openSide } = useSidePanel(AppMode.Edit);
  const selectAndReveal = useSelectAndRevealEntry();
  const editInModal = useEditInModal();

  return useCallback(
    (id: EntryId, index: number) => {
      if (editorMode !== AppMode.Edit || hasSplit) {
        editInModal(id, index);
        return;
      }
      selectAndReveal({ id, index });
      openSide();
    },
    [editInModal, editorMode, hasSplit, openSide, selectAndReveal],
  );
}
