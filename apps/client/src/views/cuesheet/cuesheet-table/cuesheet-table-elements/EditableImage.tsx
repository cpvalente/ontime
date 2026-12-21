import { memo, useState } from 'react';
import { IoTrash } from 'react-icons/io5';

import IconButton from '../../../../common/components/buttons/IconButton';
import ImageInspectDialog from '../../../../common/components/image-url/ImageInspectDialog';
import Input from '../../../../common/components/input/input/Input';
import { isImageUrl } from '../../../../common/utils/imageUrl';

import style from './EditableImage.module.scss';

interface EditableImageProps {
  initialValue: string;
  title: string;
  readOnly?: boolean;
  updateValue: (newValue: string) => void;
}

export default memo(EditableImage);

function EditableImage({ initialValue, title, readOnly, updateValue }: EditableImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [hasInvalidValue, setHasInvalidValue] = useState(false);
  const [isInspecting, setIsInspecting] = useState(false);

  const handleUpdate = (newValue: string) => {
    const value = newValue.trim();
    const isValid = value === '' || isImageUrl(value);
    setHasInvalidValue(!isValid);
    if (isValid && value !== initialValue) {
      updateValue(value);
    }
  };

  const hasFailed = failedSrc === initialValue;

  // readers cannot fix a broken link, so its image is hidden from them
  if (readOnly && (!initialValue || hasFailed)) {
    return null;
  }

  if (!initialValue) {
    return (
      <div className={style.emptyCell}>
        <Input
          variant='ghosted'
          className={style.imageInput}
          fluid
          placeholder='Paste image URL'
          onBlur={(event) => handleUpdate(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              handleUpdate(event.currentTarget.value);
            }
          }}
        />
        {hasInvalidValue && <div className={style.error}>Image links start with http:// or https://</div>}
      </div>
    );
  }

  return (
    <div className={style.imageCell} data-failed={hasFailed}>
      {hasFailed ? (
        <div className={style.error}>Image could not be loaded</div>
      ) : (
        <button
          type='button'
          className={style.preview}
          onClick={() => setIsInspecting(true)}
          aria-label={`View ${title}`}
        >
          <img loading='lazy' src={initialValue} alt='' onError={() => setFailedSrc(initialValue)} />
        </button>
      )}
      {!readOnly && (
        <IconButton
          variant='subtle-destructive'
          size='small'
          className={style.delete}
          onClick={() => handleUpdate('')}
          aria-label='Delete image'
        >
          <IoTrash />
        </IconButton>
      )}
      {isInspecting && <ImageInspectDialog src={initialValue} title={title} onClose={() => setIsInspecting(false)} />}
    </div>
  );
}
