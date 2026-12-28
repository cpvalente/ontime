import type { PropsWithChildren } from 'react';

import { Shortcut, ShortcutGroup, ShortcutGroups } from '../../../common/components/kbd/KeyboardShortcuts';
import Modal from '../../../common/components/modal/Modal';

import style from './HelpOverlay.module.scss';

interface HelpOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  note: string;
}

export default function HelpOverlay({ isOpen, onClose, note, children }: PropsWithChildren<HelpOverlayProps>) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title='Teleprompter shortcuts'
      size='compact'
      showBackdrop
      showCloseButton
      closeOnClickOutside
      bodyElements={
        <div className={style.help} data-testid='teleprompter-help'>
          <p className={style.note}>{note}</p>
          <ShortcutGroups>
            {children}
            <ShortcutGroup title='General'>
              <Shortcut label='Show this list' keys={['?']} />
            </ShortcutGroup>
          </ShortcutGroups>
        </div>
      }
    />
  );
}
