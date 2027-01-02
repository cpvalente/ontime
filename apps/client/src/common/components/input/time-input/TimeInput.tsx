import { MaybeNumber } from 'ontime-types';
import { millisToString, parseTimeInput } from 'ontime-utils';
import { KeyboardEvent, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

import { useOnUnmount } from '../../../hooks/useOnUnmount';
import { cx } from '../../../utils/styleUtils';
import { formatTimeForInput, getFormatFromSettings } from '../../../utils/time';
import Input from '../input/Input';
import TimeInputNote from './TimeInputNote';

import style from './TimeInput.module.scss';

interface TimeInputProps<T extends string> {
  id?: T;
  name: T;
  /** returns false when the time was not sent */
  submitHandler: (field: T, value: number) => boolean | void;
  /** for a time which can be cleared, others ignore an empty field */
  onClear?: (field: T) => void;
  /** null leaves the input empty, with its placeholder */
  time?: MaybeNumber;
  /** a longer time is taken as this one */
  max?: number;
  placeholder?: string;
  disabled?: boolean;
  align?: 'left' | 'center';
  delayed?: boolean;
  className?: string;
  /** a time of day follows the 12 or 24 hour format, a duration does not */
  shouldFormat?: boolean;
  /** says what else a time changes while it is typed, null when the field is cleared */
  getNote?: (value: MaybeNumber) => string | null;
}

/**
 * Leaving the field saves a new time which was typed. Escape, passing through,
 * typing the same time and text which is not a time all leave the time as it is.
 */
export default function TimeInput<T extends string>({
  id,
  name,
  submitHandler,
  onClear,
  time,
  max = Infinity,
  placeholder,
  disabled,
  align = 'center',
  delayed,
  className,
  shouldFormat,
  getNote,
}: TimeInputProps<T>) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [saved, setSaved] = useState(() => formatFieldTime(time, shouldFormat));
  /** null when the user is not typing */
  const [typed, setTyped] = useState<string | null>(null);
  // leaving the field can take it away before it renders again, which must not save twice
  const isUnsaved = useRef(false);
  const formatAs12Hr = shouldFormat && getFormatFromSettings() === '12';
  const value = typed ?? saved;

  const noteId = useId();
  const isCleared = typed?.trim() === '';
  const parsed = typed === null ? null : parseTimeInput(typed);
  const typedTime = parsed === null ? null : Math.min(parsed, max);
  const isNotTime = typed !== null && !isCleared && typedTime === null;
  const note = isNotTime ? getNotTimeNote(saved) : getChangeNote();

  function getChangeNote(): string | null {
    if (typed === null || !getNote) return null;
    if (isCleared) return time === null || !onClear ? null : getNote(null);
    return typedTime === parseTimeInput(saved) ? null : getNote(typedTime);
  }

  const save = () => {
    if (!isUnsaved.current || typed === null) return;
    isUnsaved.current = false;

    if (isCleared) {
      if (time !== null) onClear?.(name);
      return;
    }

    // the text can say less than the time, eg: without its milliseconds, so we compare what they show
    if (typedTime === null || typedTime === parseTimeInput(saved)) return;
    if (submitHandler(name, typedTime) === false) return;
    // show it until the new time arrives
    setSaved(formatFieldTime(typedTime, shouldFormat));
  };

  const handleBlur = () => {
    save();
    setTyped(null);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    if (event.key === 'Escape') isUnsaved.current = false;
    // leaving the field is what saves
    event.currentTarget.blur();
  };

  // a row which scrolls out of view takes its field away without a blur
  // other fields go away because their value took over, eg: an aux timer which starts
  useOnUnmount(() => {
    const isEntryTime = onClear !== undefined;
    if (isEntryTime) save();
  });

  // follow changes from the server, what the user is typing shows over them
  useEffect(() => setSaved(formatFieldTime(time, shouldFormat)), [time, shouldFormat]);

  // a time which changes under the cursor stays selected, so typing still replaces it
  useLayoutEffect(() => {
    if (!isUnsaved.current && document.activeElement === inputRef.current) inputRef.current?.select();
  }, [value]);

  return (
    <>
      <Input
        id={id}
        disabled={disabled}
        ref={inputRef}
        data-testid={`time-input-${name}`}
        className={cx([style.timeInput, delayed && style.delayed, className])}
        placeholder={placeholder}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => {
          isUnsaved.current = true;
          setTyped(event.target.value);
        }}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        value={value}
        aria-invalid={isNotTime || undefined}
        aria-describedby={note ? noteId : undefined}
        maxLength={11}
        style={{
          textAlign: align,
          width: formatAs12Hr ? '7.5em' : '6.5em',
        }}
      />
      {note && <TimeInputNote id={noteId} anchor={inputRef} text={note} isError={isNotTime} />}
    </>
  );
}

function getNotTimeNote(saved: string): string {
  return saved === '' ? 'Not a time' : `Not a time. Stays at ${saved}`;
}

function formatFieldTime(time: MaybeNumber | undefined, shouldFormat?: boolean): string {
  if (time === null) return '';
  if (typeof time !== 'number' || isNaN(time)) return '00:00:00';
  return shouldFormat ? formatTimeForInput(time) : millisToString(time);
}
