import { EntryId } from 'ontime-types';
import { useCallback, useRef } from 'react';

import Input from '../../../common/components/input/input/Input';
import useReactiveTextInput from '../../../common/components/input/text-input/useReactiveTextInput';
import { useEntryActionsContext } from '../../../common/context/EntryActionsContext';
import { cx } from '../../../common/utils/styleUtils';

import style from './RowField.module.scss';

interface RowTextProps {
  entryId: EntryId;
  field: 'cue' | 'title';
  value: string;
  /** shown in place of an empty value */
  emptyLabel: string;
  placeholder: string;
  isEditing: boolean;
  className?: string;
}

/** Text of a row. The field lies over the text, so a row keeps its shape when it becomes editable */
export default function RowText({
  entryId,
  field,
  value,
  emptyLabel,
  placeholder,
  isEditing,
  className,
}: RowTextProps) {
  'use memo';

  return (
    <span
      className={cx([style.text, isEditing && style.editing, className])}
      data-field={field}
      data-testid={isEditing ? undefined : `entry__${field}`}
    >
      <span className={cx([style.value, !value && style.empty])}>{value || emptyLabel}</span>
      {isEditing && <TextField entryId={entryId} field={field} value={value} placeholder={placeholder} />}
    </span>
  );
}

type TextFieldProps = Pick<RowTextProps, 'entryId' | 'field' | 'value' | 'placeholder'>;

function TextField({ entryId, field, value: initialValue, placeholder }: TextFieldProps) {
  const { updateEntry } = useEntryActionsContext();
  const ref = useRef<HTMLInputElement | null>(null);
  const submit = useCallback(
    (newValue: string) => {
      updateEntry({ id: entryId, [field]: newValue });
    },
    [entryId, field, updateEntry],
  );

  const { value, onChange, onBlur, onKeyDown } = useReactiveTextInput(initialValue, submit, ref, {
    submitOnEnter: true,
  });

  return (
    <Input
      ref={ref}
      className={style.field}
      data-testid={`entry__${field}`}
      aria-label={placeholder}
      placeholder={placeholder}
      value={value}
      onChange={onChange}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
    />
  );
}
