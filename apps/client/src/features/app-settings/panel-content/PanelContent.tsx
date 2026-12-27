import { PropsWithChildren } from 'react';
import { IoClose } from 'react-icons/io5';

import Button from '../../../common/components/buttons/Button';

import style from './PanelContent.module.scss';

interface PanelContentProps {
  title: string;
  onClose: () => void;
}

export default function PanelContent({ title, onClose, children }: PropsWithChildren<PanelContentProps>) {
  return (
    <div className={style.contentWrapper}>
      <div className={style.header}>
        <h2 className={style.title}>{title}</h2>
        <Button variant='subtle-white' onClick={onClose}>
          Close settings <IoClose />
        </Button>
      </div>
      <div className={style.content}>{children}</div>
    </div>
  );
}
