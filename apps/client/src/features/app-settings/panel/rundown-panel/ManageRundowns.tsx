import { useDisclosure } from '@mantine/hooks';
import type { ProjectRundownsList } from 'ontime-types';
import { useState } from 'react';
import {
  IoAdd,
  IoDocumentOutline,
  IoDownloadOutline,
  IoDuplicateOutline,
  IoEllipsisHorizontal,
  IoPencilOutline,
  IoTrash,
} from 'react-icons/io5';
import { TbGhost3 } from 'react-icons/tb';

import { downloadAllAsExcel, downloadAsExcel } from '../../../../common/api/excel';
import { maybeAxiosError } from '../../../../common/api/utils';
import Button from '../../../../common/components/buttons/Button';
import IconButton from '../../../../common/components/buttons/IconButton';
import ConfirmDialog from '../../../../common/components/confirm-dialog/ConfirmDialog';
import { useStopTimerConfirm } from '../../../../common/components/confirm-dialog/useStopTimerConfirm';
import { DropdownMenu } from '../../../../common/components/dropdown-menu/DropdownMenu';
import Tag from '../../../../common/components/tag/Tag';
import { useMutateProjectRundowns, useProjectRundowns } from '../../../../common/hooks-query/useProjectRundowns';
import { useDirectLinkToBackgroundEdit } from '../../../../views/cuesheet/useCuesheetRundownSelection';
import * as Panel from '../../panel-utils/PanelUtils';
import RundownRenameForm from './composite/RundownRenameForm';
import { ManageRundownForm } from './ManageRundownForm';

type ProjectRundown = ProjectRundownsList['rundowns'][number];

export default function ManageRundowns() {
  const { data } = useProjectRundowns();
  const { duplicate, remove, load, rename } = useMutateProjectRundowns();
  const { confirmStop, stopTimerDialog } = useStopTimerConfirm();
  const [isNewLoad, newHandlers] = useDisclosure();
  const [deleteTarget, setDeleteTarget] = useState<ProjectRundown | null>(null);
  const [renamingRundown, setRenamingRundown] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const requestLoad = (id: string, title: string) => {
    setActionError(null);
    confirmStop({
      title: 'Load rundown',
      confirmLabel: 'Load rundown',
      body: (
        <>
          Load <strong>{title}</strong>?
        </>
      ),
      action: () => submitRundownLoad(id),
    });
  };

  const openDelete = (rundown: ProjectRundown) => {
    setActionError(null);
    setDeleteTarget(rundown);
  };

  const openRename = (id: string) => {
    setActionError(null);
    setRenamingRundown(id);
  };

  const submitRundownLoad = async (id: string) => {
    try {
      await load(id);
    } catch (error) {
      setActionError(`Failed to load rundown. ${maybeAxiosError(error)}`);
    }
  };

  const submitRundownDuplicate = async (id: string) => {
    setActionError(null);
    setRenamingRundown(null);

    try {
      await duplicate(id);
    } catch (error) {
      setActionError(`Failed to duplicate rundown. ${maybeAxiosError(error)}`);
    }
  };

  const submitRundownRename = async (id: string, newTitle: string) => {
    try {
      await rename([id, newTitle]);
      setRenamingRundown(null);
    } catch (error) {
      setActionError(`Failed to rename rundown. ${maybeAxiosError(error)}`);
    }
  };

  const submitRundownDelete = async (id: string) => {
    setDeleteTarget(null);
    try {
      await remove(id);
    } catch (error) {
      setActionError(`Failed to delete rundown. ${maybeAxiosError(error)}`);
    }
  };

  const handleDownloadXlsx = async (rundownId: string, title: string) => {
    setActionError(null);
    try {
      await downloadAsExcel(rundownId, title);
    } catch (error) {
      setActionError(`Failed to export rundown. ${maybeAxiosError(error)}`);
    }
  };

  const handleDownloadAll = async () => {
    setActionError(null);
    try {
      await downloadAllAsExcel();
    } catch (error) {
      setActionError(`Failed to export rundowns. ${maybeAxiosError(error)}`);
    }
  };

  const navigateToCuesheet = useDirectLinkToBackgroundEdit();

  return (
    <>
      <Panel.Section>
        <Panel.Card>
          <Panel.SubHeader>
            Rundowns
            <Panel.InlineElements>
              <Button variant='subtle-white' onClick={handleDownloadAll}>
                Export all .xlsx <IoDocumentOutline />
              </Button>
              <Button
                variant='subtle-white'
                onClick={() => {
                  setActionError(null);
                  newHandlers.open();
                }}
              >
                New <IoAdd />
              </Button>
            </Panel.InlineElements>
          </Panel.SubHeader>
          <Panel.Section>
            <Panel.Error>{actionError}</Panel.Error>
            {isNewLoad && <ManageRundownForm onClose={newHandlers.close} />}
            <Panel.Table>
              <thead>
                <tr>
                  <th># Entries</th>
                  <th style={{ width: '100%' }}>Title</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data?.rundowns?.map((rundown) => {
                  const { id, numEntries, title } = rundown;
                  const isLoaded = data.loaded === id;
                  const isRenaming = renamingRundown === id;

                  if (isRenaming) {
                    return (
                      <tr key={id}>
                        <td colSpan={3}>
                          <RundownRenameForm
                            onCancel={() => setRenamingRundown(null)}
                            onSubmit={(newTitle: string) => submitRundownRename(id, newTitle)}
                            initialTitle={title}
                          />
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr key={id} data-current={isLoaded}>
                      <td>{numEntries}</td>
                      <td>
                        {title} {isLoaded && <Tag>Loaded</Tag>}
                      </td>
                      <Panel.RowActions>
                        <DropdownMenu
                          render={
                            <IconButton
                              variant='ghosted-white'
                              aria-label={`Actions for ${title}`}
                              data-testid='rundown_menu'
                            />
                          }
                          items={[
                            {
                              type: 'item',
                              icon: IoPencilOutline,
                              label: 'Rename',
                              onClick: () => openRename(id),
                            },
                            {
                              type: 'item',
                              icon: IoDownloadOutline,
                              label: 'Load',
                              onClick: () => requestLoad(id, title),
                              disabled: isLoaded,
                            },
                            {
                              type: 'item',
                              icon: IoDocumentOutline,
                              label: 'Export .xlsx',
                              onClick: () => handleDownloadXlsx(id, title),
                            },
                            {
                              type: 'item',
                              icon: IoDuplicateOutline,
                              label: 'Duplicate',
                              onClick: () => submitRundownDuplicate(id),
                            },
                            {
                              type: 'item',
                              icon: TbGhost3,
                              label: 'Edit in cuesheet',
                              onClick: () => navigateToCuesheet(id),
                            },
                            { type: 'divider' },
                            {
                              type: 'destructive',
                              icon: IoTrash,
                              label: 'Delete',
                              onClick: () => openDelete(rundown),
                              disabled: isLoaded,
                            },
                          ]}
                        >
                          <IoEllipsisHorizontal />
                        </DropdownMenu>
                      </Panel.RowActions>
                    </tr>
                  );
                })}
              </tbody>
            </Panel.Table>
          </Panel.Section>
        </Panel.Card>
      </Panel.Section>
      {deleteTarget && (
        <ConfirmDialog
          isOpen
          title='Delete rundown'
          confirmLabel='Delete rundown'
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => submitRundownDelete(deleteTarget.id)}
        >
          Delete <strong>{deleteTarget.title}</strong>? {getEntriesLost(deleteTarget.numEntries)}
        </ConfirmDialog>
      )}
      {stopTimerDialog}
    </>
  );
}

function getEntriesLost(numEntries: number): string {
  if (numEntries === 0) return 'It has no entries.';
  if (numEntries === 1) return 'Its only entry is lost for good.';
  return `Its ${numEntries} entries are lost for good.`;
}
