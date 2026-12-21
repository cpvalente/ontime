import { ChangeEvent, useState } from 'react';
import type { UseFormRegisterReturn } from 'react-hook-form';

import ImageUrlField from '../../../../common/components/image-url/ImageUrlField';
import Input from '../../../../common/components/input/input/Input';

interface CustomDataImageProps {
  initialUrl: string;
  title: string;
  className?: string;
  inputProps: UseFormRegisterReturn;
}

/** The preview follows a paste or leaving the field, not each keystroke */
export default function CustomDataImage({ initialUrl, title, className, inputProps }: CustomDataImageProps) {
  const [previewUrl, setPreviewUrl] = useState(initialUrl);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    inputProps.onChange(event);
    if ((event.nativeEvent as InputEvent).inputType === 'insertFromPaste') {
      setPreviewUrl(event.target.value);
    }
  };

  return (
    <ImageUrlField src={previewUrl} title={title || 'Image'}>
      <label>
        Image URL (optional)
        <Input
          {...inputProps}
          fluid
          className={className}
          defaultValue={initialUrl}
          placeholder='Paste image URL'
          onChange={handleChange}
          onBlur={(event) => {
            inputProps.onBlur(event);
            setPreviewUrl(event.target.value);
          }}
        />
      </label>
    </ImageUrlField>
  );
}
