import { useState } from 'react';
import {
  IoCopyOutline,
  IoDownloadOutline,
  IoEllipsisHorizontal,
  IoFolderOpenOutline,
  IoPencilOutline,
  IoShareOutline,
  IoTrash,
} from 'react-icons/io5';

import {
  deleteProject,
  duplicateProject,
  exportProject,
  loadProject,
  renameProject,
  showProjectFolder,
} from '../../../../common/api/projects';
import { invalidateAllCaches, maybeAxiosError } from '../../../../common/api/utils';
import IconButton from '../../../../common/components/buttons/IconButton';
import ConfirmDialog from '../../../../common/components/confirm-dialog/ConfirmDialog';
import { useStopTimerConfirm } from '../../../../common/components/confirm-dialog/useStopTimerConfirm';
import { DropdownMenu } from '../../../../common/components/dropdown-menu/DropdownMenu';
import { ProjectModified, ProjectName, dateCell } from '../../../../common/components/project-list/ProjectListCells';
import useInfo from '../../../../common/hooks-query/useInfo';
import { isLocalhost } from '../../../../externals';
import * as Panel from '../../panel-utils/PanelUtils';
import ProjectForm, { ProjectFormValues } from './ProjectForm';
import ProjectMergeForm from './ProjectMergeForm';

import style from './ProjectPanel.module.scss';

export type EditMode = 'rename' | 'duplicate' | 'merge' | null;

interface ProjectListItemProps {
  current?: boolean;
  id: string;
  name: string;
  title: string;
  updatedAt: string;
  onToggleEditMode: (editMode: EditMode, id: string | null) => void;
  onSubmit: () => void;
  onRefetch: () => Promise<void>;
  editingId: string | null;
  editingMode: EditMode | null;
}

export default function ProjectListItem({
  current,
  title,
  updatedAt,
  editingId,
  editingMode,
  id,
  name,
  onRefetch,
  onSubmit,
  onToggleEditMode,
}: ProjectListItemProps) {
  const { confirmStop, stopTimerDialog } = useStopTimerConfirm();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [isDeleteOpen, setDeleteOpen] = useState(false);

  const handleSubmitAction = (actionType: 'rename' | 'duplicate') => {
    return async (values: ProjectFormValues) => {
      setLoading(true);
      setSubmitError(null);
      try {
        if (!values.name) {
          setSubmitError('Name cannot be blank');
          return;
        }
        const action = actionType === 'rename' ? renameProject : duplicateProject;
        await action(id, values.name);
        await onRefetch();
        onSubmit();
      } catch (error) {
        setSubmitError(maybeAxiosError(error));
      } finally {
        setLoading(false);
      }
    };
  };

  const handleLoad = async () => {
    setLoading(true);
    setSubmitError(null);
    try {
      await loadProject(id);
      await onRefetch();
      await invalidateAllCaches();
    } catch (error) {
      setSubmitError(maybeAxiosError(error));
    } finally {
      setLoading(false);
    }
  };

  const requestLoad = () => {
    confirmStop({
      title: 'Load project',
      confirmLabel: 'Load project',
      body: (
        <>
          Load <strong>{name}</strong>?
        </>
      ),
      action: handleLoad,
    });
  };

  const handleShowFolder = async () => {
    setSubmitError(null);
    try {
      await showProjectFolder(id);
    } catch (error) {
      setSubmitError(maybeAxiosError(error));
    }
  };

  const handleDelete = async () => {
    setLoading(true);
    setSubmitError(null);
    try {
      await deleteProject(id);
      await onRefetch();
    } catch (error) {
      setSubmitError(maybeAxiosError(error));
    } finally {
      setLoading(false);
    }
  };

  const submitDelete = async () => {
    await handleDelete();
    setDeleteOpen(false);
  };

  const handleExport = async () => {
    setSubmitError(null);
    try {
      await exportProject(id, name);
    } catch (error) {
      setSubmitError(maybeAxiosError(error));
    }
  };

  const handleToggleEditMode = (editMode: EditMode, projectId: string | null) => {
    setSubmitError(null);
    onToggleEditMode(editMode, projectId);
  };

  const handleCancel = () => {
    handleToggleEditMode(null, null);
  };

  const isCurrentlyBeingEdited = id === editingId;
  const showProjectForm = (editingMode === 'rename' || editingMode === 'duplicate') && isCurrentlyBeingEdited;
  const showMergeForm = editingMode === 'merge' && isCurrentlyBeingEdited;

  return (
    <>
      {submitError && (
        <tr key='name-error'>
          <td colSpan={99}>
            <Panel.Error>{submitError}</Panel.Error>
          </td>
        </tr>
      )}
      <tr
        key={id}
        data-current={Boolean(current) && !isCurrentlyBeingEdited}
        className={isCurrentlyBeingEdited ? style.isEditing : undefined}
      >
        {showProjectForm ? (
          <td colSpan={99}>
            <ProjectForm
              action={editingMode}
              name={name}
              onSubmit={editingMode === 'duplicate' ? handleSubmitAction('duplicate') : handleSubmitAction('rename')}
              onCancel={handleCancel}
            />
          </td>
        ) : (
          <>
            <td className={style.containCell}>
              <ProjectName name={name} title={title} />
            </td>
            <td className={dateCell}>
              <ProjectModified updatedAt={updatedAt} isLoaded={Boolean(current)} />
            </td>
            <Panel.RowActions>
              <ActionMenu
                current={current}
                id={id}
                name={name}
                onChangeEditMode={handleToggleEditMode}
                onDelete={() => setDeleteOpen(true)}
                onExport={handleExport}
                onShowFolder={handleShowFolder}
                onLoad={requestLoad}
                isDisabled={loading || showMergeForm}
                onMerge={() => handleToggleEditMode('merge', id)}
              />
            </Panel.RowActions>
          </>
        )}
      </tr>
      {showMergeForm && <ProjectMergeForm onClose={handleCancel} projectId={id} name={name} />}
      <ConfirmDialog
        isOpen={isDeleteOpen}
        title='Delete project'
        confirmLabel='Delete project'
        loading={loading}
        onClose={() => setDeleteOpen(false)}
        onConfirm={submitDelete}
      >
        Delete <strong>{name}</strong>? This cannot be undone.
      </ConfirmDialog>
      {stopTimerDialog}
    </>
  );
}

interface ActionMenuProps {
  current?: boolean;
  id: string;
  name: string;
  isDisabled: boolean;
  onChangeEditMode: (editMode: EditMode, id: string) => void;
  onDelete: () => void;
  onExport: () => Promise<void>;
  onLoad: () => void;
  onMerge: () => void;
  onShowFolder: () => Promise<void>;
}
function ActionMenu(props: ActionMenuProps) {
  const { current, id, name, isDisabled, onChangeEditMode, onDelete, onExport, onLoad, onMerge, onShowFolder } = props;
  const { data: info } = useInfo();

  const handleRename = () => {
    onChangeEditMode('rename', id);
  };

  const handleDuplicate = () => {
    onChangeEditMode('duplicate', id);
  };

  return (
    <DropdownMenu
      render={<IconButton variant='ghosted-white' aria-label={`Actions for ${name}`} />}
      disabled={isDisabled}
      items={[
        {
          type: 'item',
          icon: IoDownloadOutline,
          label: 'Load',
          onClick: onLoad,
          disabled: current,
        },
        {
          type: 'item',
          icon: IoDownloadOutline,
          label: 'Merge into loaded project',
          onClick: onMerge,
          disabled: current,
        },
        { type: 'item', icon: IoPencilOutline, label: 'Rename', onClick: handleRename },
        { type: 'item', icon: IoCopyOutline, label: 'Duplicate', onClick: handleDuplicate },
        { type: 'item', icon: IoShareOutline, label: 'Export project', onClick: onExport },
        // the folder is on the machine running Ontime, the desktop app can open it
        ...(isLocalhost && info.canShowFolders
          ? [{ type: 'item' as const, icon: IoFolderOpenOutline, label: 'Show project folder', onClick: onShowFolder }]
          : []),
        { type: 'divider' },
        { type: 'destructive', icon: IoTrash, label: 'Delete', onClick: onDelete, disabled: current },
      ]}
    >
      <IoEllipsisHorizontal />
    </DropdownMenu>
  );
}
