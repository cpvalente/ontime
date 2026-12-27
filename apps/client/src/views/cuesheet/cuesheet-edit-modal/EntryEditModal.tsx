import { memo, useEffect } from 'react';

import Modal from '../../../common/components/modal/Modal';
import { useRundownScope } from '../../../common/context/RundownScopeContext';
import useRundown from '../../../common/hooks-query/useRundown';
import CuesheetEntryEditor from '../../../features/rundown/entry-editor/CuesheetEventEditor';
import { useEditModal } from './useEditModal';

export default memo(EntryEditModal);
function EntryEditModal() {
  const { rundownId, scopeId } = useRundownScope();
  const { data: rundown } = useRundown();
  const entryId = useEditModal((state) => state.selectedEntryId);
  const selectedRundownId = useEditModal((state) => state.selectedRundownId);
  const selectedScopeId = useEditModal((state) => state.selectedScopeId);
  const closeModal = useEditModal((state) => state.clearSelection);

  const isOpen = entryId !== null && selectedRundownId === rundownId && selectedScopeId === scopeId;

  // the scope moved to another rundown while the modal was open
  useEffect(() => {
    if (entryId !== null && selectedScopeId === scopeId && !isOpen) closeModal();
  }, [entryId, selectedScopeId, scopeId, isOpen, closeModal]);

  // the split can close under the modal, an entry left behind would keep the rundown shortcuts off
  useEffect(
    () => () => {
      const { selectedScopeId, clearSelection } = useEditModal.getState();
      if (selectedScopeId === scopeId) clearSelection();
    },
    [scopeId],
  );

  if (!isOpen) {
    return null;
  }

  return (
    <Modal
      isOpen
      onClose={closeModal}
      size='compact'
      title='Edit entry'
      showCloseButton
      bodyElements={<CuesheetEntryEditor entryId={entryId} rundown={rundown} />}
    />
  );
}
