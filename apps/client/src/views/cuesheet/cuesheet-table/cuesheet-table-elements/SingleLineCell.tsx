import { memo, useRef } from 'react';

import Input from '../../../../common/components/input/input/Input';
import useReactiveTextInput from '../../../../common/components/input/text-input/useReactiveTextInput';

interface SingleLineCellProps {
  initialValue: string;
  fieldId?: string;
  fieldLabel?: string;
  handleUpdate: (newValue: string) => void;
}

export default memo(SingleLineCell);

function SingleLineCell({ initialValue, fieldId, fieldLabel, handleUpdate }: SingleLineCellProps) {
  const ref = useRef<HTMLInputElement | null>(null);

  const { value, onChange, onBlur, onKeyDown } = useReactiveTextInput(initialValue, handleUpdate, ref, {
    allowKeyboardNavigation: true,
    submitOnEnter: true, // single line should submit on enter
    submitOnCtrlEnter: true,
  });

  return (
    <Input
      ref={ref}
      variant='ghosted'
      fluid
      value={value}
      onChange={onChange}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      data-testid={fieldId ? `cuesheet-editor-${fieldId}` : undefined}
      aria-label={fieldLabel ? `${fieldLabel} editor` : undefined}
    />
  );
}
