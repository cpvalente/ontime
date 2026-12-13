import { Toolbar } from '@base-ui/react/toolbar';
import { useDisclosure } from '@mantine/hooks';
import { memo, useCallback } from 'react';
import { IoEllipsisHorizontal, IoList, IoTrash } from 'react-icons/io5';
import { LuColumns2 } from 'react-icons/lu';

import Button from '../../../common/components/buttons/Button';
import IconButton from '../../../common/components/buttons/IconButton';
import Dialog from '../../../common/components/dialog/Dialog';
import { DropdownMenu } from '../../../common/components/dropdown-menu/DropdownMenu';
import { useEntryActionsContext } from '../../../common/context/EntryActionsContext';
import { useProjectRundowns } from '../../../common/hooks-query/useProjectRundowns';
import { EditorLayoutMode, useEditorLayout } from '../../../views/editor/useEditorLayout';
import useAppSettingsNavigation from '../../app-settings/useAppSettingsNavigation';
import { useEventSelection } from '../useEventSelection';

import style from './RundownHeader.module.scss';

interface RundownMenuProps {
  allowNavigation?: boolean;
}

export default memo(RundownMenu);
function RundownMenu({ allowNavigation }: RundownMenuProps) {
  const [isOpen, handlers] = useDisclosure();

  const clearSelectedEvents = useEventSelection((state) => state.clearSelectedEvents);
  const { deleteAllEntries } = useEntryActionsContext();
  const { setLocation, isOpen: isSettingsOpen } = useAppSettingsNavigation();
  const { layoutMode, splitRundownId, setSplitRundownId } = useEditorLayout();
  const { data: projectRundowns } = useProjectRundowns();

  // opens beside the loaded rundown the first other rundown, or the loaded one if it is the only one
  const openSplit = () => {
    const other = projectRundowns.rundowns.find((rundown) => rundown.id !== projectRundowns.loaded);
    setSplitRundownId(other?.id ?? projectRundowns.loaded);
  };

  const deleteAll = useCallback(() => {
    deleteAllEntries();
    clearSelectedEvents();
    handlers.close();
  }, [clearSelectedEvents, deleteAllEntries, handlers]);

  return (
    <>
      <div className={style.apart}>
        <DropdownMenu
          render={<Toolbar.Button render={<IconButton variant='subtle-white' aria-label='Rundown menu' />} />}
          items={[
            {
              type: 'item',
              label: 'Manage Rundowns...',
              icon: IoList,
              onClick: () => setLocation('rundown__rundowns'),
              disabled: !allowNavigation,
            },
            // the chosen side of an open split closes it with its own button
            ...(layoutMode === EditorLayoutMode.PLANNING && allowNavigation && !splitRundownId
              ? [{ type: 'item' as const, label: 'Split with another rundown', icon: LuColumns2, onClick: openSplit }]
              : []),
            { type: 'divider' },
            {
              type: 'destructive',
              label: 'Clear all',
              icon: IoTrash,
              onClick: handlers.open,
            },
          ]}
        >
          <IoEllipsisHorizontal />
        </DropdownMenu>
      </div>

      <Dialog
        // the dialog renders outside the editor, which the settings only hide
        isOpen={isOpen && !isSettingsOpen}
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
