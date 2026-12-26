import { EntryId } from 'ontime-types';
import { useCallback } from 'react';

import { useRundownScope } from '../../common/context/RundownScopeContext';
import { AppMode } from '../../ontimeConfig';
import { useEditModal } from '../../views/cuesheet/cuesheet-edit-modal/useEditModal';
import { useSidePanel } from '../../views/editor/useSidePanel';
import { useSplitRundown } from '../../views/editor/useSplitRundown';
import { useEditorFollowMode } from './useEditorFollowMode';
import { useSelectAndRevealEntry } from './useSelectAndRevealEntry';

/**
 * Opens an entry for editing, since nothing is edited in Run: selects it, goes to Edit
 * and shows its editor, in a dialog while a split takes the place of the side
 */
export function useEditEntry() {
  const { rundownId, scopeId } = useRundownScope();
  const { editorMode, setEditorMode } = useEditorFollowMode();
  const { hasSplit } = useSplitRundown();
  const { open: openSide } = useSidePanel(AppMode.Edit);
  const setEditableEntry = useEditModal((state) => state.setEditableEntry);
  const selectAndReveal = useSelectAndRevealEntry();

  return useCallback(
    (id: EntryId, index: number) => {
      selectAndReveal({ id, index });
      if (editorMode !== AppMode.Edit) setEditorMode(AppMode.Edit);
      if (hasSplit) {
        setEditableEntry(id, rundownId, scopeId);
      } else {
        openSide();
      }
    },
    [editorMode, hasSplit, openSide, rundownId, scopeId, selectAndReveal, setEditableEntry, setEditorMode],
  );
}
