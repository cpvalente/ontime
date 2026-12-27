import type { ReactNode } from 'react';

import { useOnLoadedProjectChange } from '../../hooks-query/useProjectList';
import Button from '../buttons/Button';
import Dialog from '../dialog/Dialog';

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  variant?: 'destructive' | 'primary';
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export default function ConfirmDialog({
  isOpen,
  title,
  children,
  confirmLabel,
  variant = 'destructive',
  loading,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  // the question is about the project it was asked in
  useOnLoadedProjectChange(onClose);

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      showBackdrop
      showCloseButton
      bodyElements={<p>{children}</p>}
      footerElements={
        <>
          <Button variant='subtle-white' size='large' onClick={onClose}>
            Cancel
          </Button>
          <Button variant={variant} size='large' onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    />
  );
}
