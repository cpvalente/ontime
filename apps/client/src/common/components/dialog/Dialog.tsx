import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import type { ReactNode } from 'react';
import { IoClose } from 'react-icons/io5';

import { cx } from '../../utils/styleUtils';
import IconButton from '../buttons/IconButton';

import style from './Dialog.module.scss';

interface DialogProps {
  isOpen: boolean;
  title: string;
  showCloseButton?: boolean;
  showBackdrop?: boolean;
  size?: 'medium' | 'wide';
  bodyElements: ReactNode;
  footerElements?: ReactNode;
  onClose: () => void;
}

export default function Dialog({
  isOpen,
  title,
  showCloseButton,
  showBackdrop,
  size = 'medium',
  bodyElements,
  footerElements,
  onClose,
}: DialogProps) {
  return (
    <BaseDialog.Root
      open={isOpen}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
    >
      <BaseDialog.Portal>
        {showBackdrop && <BaseDialog.Backdrop className={style.backdrop} />}
        <BaseDialog.Popup className={cx([style.dialog, size === 'wide' && style.wide])}>
          <div className={style.title}>
            <BaseDialog.Title className={style.titleText}>{title}</BaseDialog.Title>
            {showCloseButton && (
              <IconButton variant='subtle-white' aria-label='Close' onClick={onClose}>
                <IoClose />
              </IconButton>
            )}
          </div>
          <div className={style.body}>{bodyElements}</div>
          {footerElements && <div className={style.footer}>{footerElements}</div>}
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
