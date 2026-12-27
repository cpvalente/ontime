import { MaybeNumber } from 'ontime-types';
import { KeyboardEvent, PropsWithChildren, memo, useEffect, useRef, useState } from 'react';

import TimeField from '../../../../common/components/input/time-input/TimeInput';
import TextLikeInput from './TextLikeInput';

import style from './TimeInput.module.scss';

interface TimeInputProps {
  initialValue: number;
  lockedValue: boolean;
  delayed?: boolean;
  /** a time of day follows the 12 or 24 hour format */
  isDuration?: boolean;
  /** null when the user clears the time */
  onSubmit: (value: MaybeNumber) => void;
  /** says what else a time changes while it is typed */
  getNote?: (value: MaybeNumber) => string | null;
}

export default memo(TimeInput);

/** Shows a time as the table formats it, which turns into a field once it is opened */
function TimeInput({
  initialValue,
  lockedValue,
  delayed,
  isDuration,
  onSubmit,
  getNote,
  children,
}: PropsWithChildren<TimeInputProps>) {
  const [isEditing, setIsEditing] = useState(false);
  const fieldRef = useRef<HTMLDivElement>(null);

  // the field takes the focus once it is opened
  useEffect(() => {
    if (isEditing) fieldRef.current?.querySelector('input')?.focus();
  }, [isEditing]);

  /** Runs after the field handled the key, and gives the arrow keys back to the cells */
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key.startsWith('Arrow')) {
      // move in the text
      event.stopPropagation();
      return;
    }
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    event.stopPropagation();
    event.currentTarget.closest('td')?.focus();
  };

  if (!isEditing) {
    return (
      <TextLikeInput
        // Tab stops at the cell, which opens this with Enter, F2 or typing
        tabIndex={-1}
        data-opens-field
        onFocus={() => setIsEditing(true)}
        muted={!lockedValue}
        offset={delayed ? 'over' : undefined}
      >
        {children}
      </TextLikeInput>
    );
  }

  return (
    <div ref={fieldRef} onKeyDown={handleKeyDown} onBlur={() => setIsEditing(false)}>
      <TimeField
        name='cuesheet'
        time={initialValue}
        submitHandler={(_field, value) => onSubmit(value)}
        onClear={() => onSubmit(null)}
        getNote={getNote}
        shouldFormat={!isDuration}
        align='left'
        className={style.field}
      />
    </div>
  );
}
