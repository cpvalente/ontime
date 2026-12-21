import { useState } from 'react';
import {
  IoCopyOutline,
  IoDocumentOutline,
  IoDownloadOutline,
  IoEllipsisHorizontal,
  IoFolderOpenOutline,
  IoPencilOutline,
  IoTrash,
} from 'react-icons/io5';

import {
  deleteProject,
  downloadProject,
  duplicateProject,
  loadProject,
  renameProject,
} from '../../../../common/api/db';
import { invalidateAllCaches, maybeAxiosError } from '../../../../common/api/utils';
import Button from '../../../../common/components/buttons/Button';
import IconButton from '../../../../common/components/buttons/IconButton';
import Dialog from '../../../../common/components/dialog/Dialog';
import { DropdownMenu } from '../../../../common/components/dropdown-menu/DropdownMenu';
import Tag from '../../../../common/components/tag/Tag';
import { useElectronEvent } from '../../../../common/hooks/useElectronEvent';
import { cx } from '../../../../common/utils/styleUtils';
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
  const { sendToElectron } = useElectronEvent();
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

  const handleDownload = async () => {
    setSubmitError(null);
    try {
      await downloadProject(id, name);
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
  const classes = cx([current && !isCurrentlyBeingEdited && style.current, isCurrentlyBeingEdited && style.isEditing]);

  return (
    <>
      {submitError && (
        <tr key='name-error'>
          <td colSpan={99}>
            <Panel.Error>{submitError}</Panel.Error>
          </td>
        </tr>
      )}
      <tr key={id} className={classes}>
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
              {name}
              {/* the name is what the user manages, the title is what the project calls itself */}
              {title && title !== name && <div className={style.projectTitle}>{title}</div>}
            </td>
            <td>{current ? <Tag variant='active'>Loaded</Tag> : new Date(updatedAt).toLocaleString()}</td>
            <td>
              <ActionMenu
                current={current}
                id={id}
                onChangeEditMode={handleToggleEditMode}
                onDelete={() => setDeleteOpen(true)}
                onDownload={handleDownload}
                onShowFolder={() => sendToElectron('reveal-project-folder', id)}
                onLoad={handleLoad}
                isDisabled={loading || showMergeForm}
                onMerge={() => handleToggleEditMode('merge', id)}
              />
            </td>
          </>
        )}
      </tr>
      {showMergeForm && <ProjectMergeForm onClose={handleCancel} projectId={id} name={name} />}
      <Dialog
        isOpen={isDeleteOpen}
        onClose={() => setDeleteOpen(false)}
        title='Delete project'
        showBackdrop
        showCloseButton
        bodyElements={
          <p>
            Delete <strong>{name}</strong>? This cannot be undone.
          </p>
        }
        footerElements={
          <>
            <Button size='large' onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button variant='destructive' size='large' onClick={submitDelete} loading={loading}>
              Delete project
            </Button>
          </>
        }
      />
    </>
  );
}

interface ActionMenuProps {
  current?: boolean;
  id: string;
  isDisabled: boolean;
  onChangeEditMode: (editMode: EditMode, id: string) => void;
  onDelete: () => void;
  onDownload: () => Promise<void>;
  onLoad: () => Promise<void>;
  onMerge: () => void;
  onShowFolder: () => void;
}
function ActionMenu(props: ActionMenuProps) {
  const { current, id, isDisabled, onChangeEditMode, onDelete, onDownload, onLoad, onMerge, onShowFolder } = props;
  const { isElectron } = useElectronEvent();

  const handleRename = () => {
    onChangeEditMode('rename', id);
  };

  const handleDuplicate = () => {
    onChangeEditMode('duplicate', id);
  };

  return (
    <DropdownMenu
      render={<IconButton variant='ghosted-white' />}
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
          label: 'Partial Load',
          onClick: onMerge,
          disabled: current,
        },
        { type: 'item', icon: IoPencilOutline, label: 'Rename', onClick: handleRename },
        { type: 'item', icon: IoCopyOutline, label: 'Duplicate', onClick: handleDuplicate },
        { type: 'item', icon: IoDocumentOutline, label: 'Download project file', onClick: onDownload },
        // the folder is on the machine running Ontime, the desktop app can open it
        ...(isElectron
          ? [{ type: 'item' as const, icon: IoFolderOpenOutline, label: 'Show project folder', onClick: onShowFolder }]
          : []),
        { type: 'divider' },
        { type: 'item', icon: IoTrash, label: 'Delete', onClick: onDelete, disabled: current },
      ]}
    >
      <IoEllipsisHorizontal />
    </DropdownMenu>
  );
}
