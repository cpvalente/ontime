import { EntryId } from 'ontime-types';
import { useCallback } from 'react';

import { AppMode } from '../../ontimeConfig';
import { useEditorFollowMode } from './useEditorFollowMode';
import { useSelectAndRevealEntry } from './useSelectAndRevealEntry';

/** Opens an entry for editing: selects it and goes to Edit, since nothing is edited in Run */
export function useEditEntry() {
  const { editorMode, setEditorMode } = useEditorFollowMode();
  const selectAndReveal = useSelectAndRevealEntry();

  return useCallback(
    (id: EntryId, index: number) => {
      selectAndReveal({ id, index });
      if (editorMode !== AppMode.Edit) setEditorMode(AppMode.Edit);
    },
    [editorMode, selectAndReveal, setEditorMode],
  );
}
