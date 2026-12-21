import { PropsWithChildren, useState } from 'react';

import { cx } from '../../utils/styleUtils';
import ImageInspectDialog from './ImageInspectDialog';

import style from './ImageUrl.module.scss';

interface ImageUrlFieldProps {
  /** the committed link, not each keystroke, so a half typed one is not loaded */
  src: string;
  /** names the image in the inspect dialog */
  title: string;
}

/**
 * Lays out the caller's URL input next to a preview of its image, which opens a larger view on click
 */
export default function ImageUrlField({ src, title, children }: PropsWithChildren<ImageUrlFieldProps>) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [isInspecting, setIsInspecting] = useState(false);

  const url = src.trim();
  // views show any link which loads (eg: a relative one), so loading is the only check
  const hasFailed = failedSrc === url;
  const showImage = url !== '' && !hasFailed;

  return (
    <div className={cx([style.field, showImage && style.withImage])}>
      <div className={style.input}>
        {children}
        {hasFailed && <div className={style.error}>Image could not be loaded</div>}
      </div>
      {showImage && (
        <button
          type='button'
          className={style.preview}
          onClick={() => setIsInspecting(true)}
          aria-label={`View ${title}`}
        >
          <img src={url} alt='' loading='lazy' className={style.image} onError={() => setFailedSrc(url)} />
        </button>
      )}
      {isInspecting && <ImageInspectDialog src={url} title={title} onClose={() => setIsInspecting(false)} />}
    </div>
  );
}
