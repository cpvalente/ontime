import { SupportedEntry } from 'ontime-types';
import { memo } from 'react';
import { IoAdd, IoArrowDown, IoArrowUp, IoDuplicateOutline, IoOptions, IoTrash } from 'react-icons/io5';
import { TbFlagFilled } from 'react-icons/tb';

import { PositionedDropdownMenu } from '../../../../common/components/dropdown-menu/DropdownMenu';
import { useEntryActionsContext } from '../../../../common/context/EntryActionsContext';
import { useRundownScope } from '../../../../common/context/RundownScopeContext';
import { clipboardOptions } from '../../../../features/rundown/rundownClipboard';
import { useEditModal } from '../../cuesheet-edit-modal/useEditModal';
import { useCuesheetPermissions } from '../../useTablePermissions';
import { useCuesheetTableMenu } from './useCuesheetTableMenu';

export default memo(TableMenu);

function TableMenu() {
  const {
    isOpen,
    entryId,
    entryIndex,
    parentId,
    flag,
    position,
    scopeId: menuScopeId,
    closeMenu,
  } = useCuesheetTableMenu();
  const entryActions = useEntryActionsContext();
  const { addEntry, clone, deleteEntry, move, updateEntry } = entryActions;
  const showModal = useEditModal((state) => state.setEditableEntry);
  const { rundownId, scopeId, selectionStore } = useRundownScope();
  const permissions = useCuesheetPermissions();

  if (!isOpen || menuScopeId !== scopeId) {
    return null;
  }

  return (
    <PositionedDropdownMenu
      isOpen
      onClose={closeMenu}
      items={[
        {
          type: 'item',
          label: 'Edit...',
          onClick: () => showModal(entryId, rundownId, scopeId),
          icon: IoOptions,
          disabled: !permissions.canEditEntries,
        },
        { type: 'divider' },
        {
          type: 'item',
          label: flag ? 'Remove flag' : 'Add flag',
          onClick: () => updateEntry({ id: entryId, flag: !flag }),
          icon: TbFlagFilled,
          disabled: flag === null || !permissions.canFlag,
        },
        { type: 'divider' },
        {
          type: 'item',
          label: 'Add event above',
          onClick: () => addEntry({ type: SupportedEntry.Event, parent: parentId }, { before: entryId }),
          icon: IoAdd,
          disabled: !permissions.canCreateEntries,
        },
        {
          type: 'item',
          label: 'Add event below',
          onClick: () => addEntry({ type: SupportedEntry.Event, parent: parentId }, { after: entryId }),
          icon: IoAdd,
          disabled: !permissions.canCreateEntries,
        },
        {
          type: 'item',
          label: 'Clone event',
          onClick: () => clone(entryId),
          icon: IoDuplicateOutline,
          disabled: !permissions.canCreateEntries,
        },
        // the shortcuts belong to the rundown list, the table has none
        ...(permissions.canCreateEntries
          ? clipboardOptions(entryId, { rundownId, selectionStore }, entryActions).map((option) => ({
              ...option,
              shortcut: undefined,
            }))
          : []),
        { type: 'divider' },
        {
          type: 'item',
          label: 'Move up',
          onClick: () => move(entryId, 'up'),
          icon: IoArrowUp,
          disabled: entryIndex < 1 || !permissions.canEditEntries,
        },
        {
          type: 'item',
          label: 'Move down',
          onClick: () => move(entryId, 'down'),
          icon: IoArrowDown,
          disabled: !permissions.canEditEntries,
        },
        { type: 'divider' },
        {
          type: 'item',
          label: 'Delete',
          onClick: () => deleteEntry([entryId]),
          icon: IoTrash,
          disabled: !permissions.canEditEntries,
        },
      ]}
      position={position}
    />
  );
}
