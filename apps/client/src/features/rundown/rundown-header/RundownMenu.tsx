import { Toolbar } from '@base-ui/react/toolbar';
import { useDisclosure } from '@mantine/hooks';
import { memo, useCallback } from 'react';
import { IoEllipsisHorizontal, IoList, IoTrash } from 'react-icons/io5';
import { TbListNumbers } from 'react-icons/tb';

import Button from '../../../common/components/buttons/Button';
import IconButton from '../../../common/components/buttons/IconButton';
import Dialog from '../../../common/components/dialog/Dialog';
import { DropdownMenu } from '../../../common/components/dropdown-menu/DropdownMenu';
import { useEntryActionsContext } from '../../../common/context/EntryActionsContext';
import { useRundownScope } from '../../../common/context/RundownScopeContext';
import { AppMode } from '../../../ontimeConfig';
import useAppSettingsNavigation from '../../app-settings/useAppSettingsNavigation';
import { useRenumberCuesDialogStore } from '../renumber-cues-dialog/RenumberCuesDialog';
import { useEditorFollowMode } from '../useEditorFollowMode';
import { useEventSelection } from '../useEventSelection';

interface RundownMenuProps {
  allowNavigation?: boolean;
}

export default memo(RundownMenu);
function RundownMenu({ allowNavigation }: RundownMenuProps) {
  const [isOpen, handlers] = useDisclosure();

  const clearSelectedEvents = useEventSelection((state) => state.clearSelectedEvents);
  const { deleteAllEntries } = useEntryActionsContext();
  const { setLocation } = useAppSettingsNavigation();
  const { editorMode } = useEditorFollowMode();
  const { scopeId } = useRundownScope();
  const openRenumberDialog = useRenumberCuesDialogStore((state) => state.onOpen);

  const deleteAll = useCallback(() => {
    deleteAllEntries();
    clearSelectedEvents();
    handlers.close();
  }, [clearSelectedEvents, deleteAllEntries, handlers]);

  return (
    <>
      <DropdownMenu
        render={<Toolbar.Button render={<IconButton variant='ghosted-white' aria-label='Rundown menu' />} />}
        items={[
          {
            type: 'item',
            label: 'Manage Rundowns...',
            icon: IoList,
            onClick: () => setLocation('rundown__rundowns'),
            disabled: !allowNavigation,
          },
          // nothing is destroyed and no dialog opens in Run
          ...(editorMode === AppMode.Edit
            ? [
                {
                  type: 'item' as const,
                  label: 'Renumber cues',
                  icon: TbListNumbers,
                  onClick: () => openRenumberDialog(scopeId),
                },
                { type: 'divider' as const },
                { type: 'destructive' as const, label: 'Clear all', icon: IoTrash, onClick: handlers.open },
              ]
            : []),
        ]}
      >
        <IoEllipsisHorizontal />
      </DropdownMenu>

      <Dialog
        isOpen={isOpen}
        onClose={handlers.close}
        title='Clear rundown'
        showBackdrop
        showCloseButton
        bodyElements={
          <>
            You will lose all data in your rundown. <br /> Are you sure?
          </>
        }
        footerElements={
          <>
            <Button variant='ghosted-white' size='large' onClick={handlers.close}>
              Cancel
            </Button>
            <Button variant='destructive' size='large' onClick={deleteAll}>
              Delete all
            </Button>
          </>
        }
      />
    </>
  );
}
