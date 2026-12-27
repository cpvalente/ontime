import { CustomViewSummary } from 'ontime-types';
import { useState } from 'react';
import { IoCloudUploadOutline } from 'react-icons/io5';

import { deleteCustomView } from '../../../../common/api/customViews';
import { maybeAxiosError } from '../../../../common/api/utils';
import Button from '../../../../common/components/buttons/Button';
import ConfirmDialog from '../../../../common/components/confirm-dialog/ConfirmDialog';
import * as Panel from '../../panel-utils/PanelUtils';
import CustomViewsListItem from './CustomViewsListItem';

interface CustomViewsListProps {
  views: CustomViewSummary[];
  onOpenUpload: () => void;
  onMutate: () => void;
  onError: (message: string) => void;
}

export default function CustomViewsList({ views, onOpenUpload, onMutate, onError }: CustomViewsListProps) {
  const [targetSlug, setTargetSlug] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const openDelete = (slug: string) => {
    setTargetSlug(slug);
  };

  const submitDelete = async () => {
    if (!targetSlug) {
      return;
    }

    try {
      setIsDeleting(true);
      await deleteCustomView(targetSlug);
      onMutate();
    } catch (error) {
      onError(maybeAxiosError(error));
    } finally {
      setIsDeleting(false);
      setTargetSlug(null);
    }
  };

  return (
    <>
      <Panel.Table>
        <thead>
          <tr>
            <th>Name</th>
            <th>URL</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {views.length === 0 && (
            <Panel.TableEmpty
              title='No custom views yet'
              description='Upload a self-contained index.html to serve your own view alongside the built-in ones.'
              action={
                <Button variant='primary' onClick={onOpenUpload}>
                  Upload view <IoCloudUploadOutline />
                </Button>
              }
            />
          )}
          {views.map((view, index) => (
            <CustomViewsListItem
              key={view.slug}
              slug={view.slug}
              index={index}
              onDelete={openDelete}
              onError={onError}
            />
          ))}
        </tbody>
      </Panel.Table>
      {targetSlug !== null && (
        <ConfirmDialog
          isOpen
          onClose={() => setTargetSlug(null)}
          title='Delete custom view'
          confirmLabel='Delete custom view'
          loading={isDeleting}
          onConfirm={submitDelete}
        >
          Delete <strong>{targetSlug}</strong>? This cannot be undone.
        </ConfirmDialog>
      )}
    </>
  );
}
