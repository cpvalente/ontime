import { useState } from 'react';
import { IoOpenOutline } from 'react-icons/io5';

import { isImageUrl } from '../../utils/imageUrl';
import Button from '../buttons/Button';
import Dialog from '../dialog/Dialog';

import style from './ImageUrl.module.scss';

interface ImageInspectDialogProps {
  src: string;
  title: string;
  onClose: () => void;
}

/** Mount only while open, so closed fields and cells carry no dialog */
export default function ImageInspectDialog({ src, title, onClose }: ImageInspectDialogProps) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  return (
    <Dialog
      isOpen
      onClose={onClose}
      title={title}
      size='wide'
      showBackdrop
      showCloseButton
      bodyElements={
        <>
          <img
            src={src}
            alt=''
            className={style.inspectImage}
            onLoad={(event) =>
              setSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })
            }
          />
          <div className={style.inspectMeta}>
            <span className={style.inspectUrl}>{src}</span>
            {size && (
              <span className={style.inspectSize}>
                {size.width} × {size.height} px
              </span>
            )}
          </div>
        </>
      }
      footerElements={
        // stored values are not validated, only open web links
        isImageUrl(src) && (
          <Button onClick={() => window.open(src, '_blank', 'noopener,noreferrer')}>
            <IoOpenOutline />
            Open in new tab
          </Button>
        )
      }
    />
  );
}
