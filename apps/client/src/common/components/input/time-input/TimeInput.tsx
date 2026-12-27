import { MaybeNumber } from 'ontime-types';
import { millisToString, parseUserTime } from 'ontime-utils';
import { FocusEvent, KeyboardEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { cx } from '../../../utils/styleUtils';
import { formatTime, getFormatFromSettings } from '../../../utils/time';
import Input from '../input/Input';

import style from './TimeInput.module.scss';

interface TimeInputProps<T extends string> {
  id?: T;
  name: T;
  submitHandler: (field: T, value: string) => void;
  /** null leaves the input empty, with its placeholder */
  time?: MaybeNumber;
  placeholder?: string;
  disabled?: boolean;
  align?: 'left' | 'center';
  delayed?: boolean;
  className?: string;
  shouldFormat?: boolean;
}

export default function TimeInput<T extends string>({
  id,
  name,
  submitHandler,
  time,
  placeholder,
  disabled,
  align = 'center',
  delayed,
  className,
  shouldFormat,
}: TimeInputProps<T>) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  // formatted from the first render, a field which is focused as it appears selects its text
  const [value, setValue] = useState(() => formatFieldTime(time, shouldFormat));
  const ignoreChange = useRef(false);
  const isTyping = useRef(false);
  const formatAs12Hr = useMemo(() => shouldFormat && getFormatFromSettings() === '12', [shouldFormat]);

  /**
   * @description Resets input value to given
   */
  const resetValue = useCallback(() => {
    setValue(formatFieldTime(time, shouldFormat));
  }, [time, shouldFormat]);

  /**
   * @description Selects input text on focus
   */
  const handleFocus = useCallback(() => {
    inputRef.current?.select();
  }, []);

  /**
   * @description Submit handler
   * @param {string} newValue
   */
  const handleSubmit = useCallback(
    (newValue: string) => {
      // Check if there is anything there
      if (newValue === '') {
        return false;
      }

      // we dont know the values in the rundown, escalate to handler
      if (newValue.startsWith('p') || newValue.startsWith('+')) {
        submitHandler(name, newValue);
        return true;
      }

      const valueInMillis = parseUserTime(newValue);
      if (valueInMillis === time) {
        return false;
      }

      submitHandler(name, newValue);
      return true;
    },
    [name, submitHandler, time],
  );

  /**
   * @description Prepare time fields
   * @param {string} value string to be parsed
   */
  const validateAndSubmit = useCallback(
    (newValue: string) => {
      const success = handleSubmit(newValue);
      if (!success) {
        resetValue();
      }
    },
    [handleSubmit, resetValue],
  );

  /**
   * @description Handles common keys for submit and cancel
   * @param {KeyboardEvent} event
   */
  const onKeyDownHandler = useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key === 'Enter') {
        inputRef.current?.blur();
      }
      if (event.key === 'Escape') {
        ignoreChange.current = true;
        inputRef.current?.blur();
        resetValue();
      }
    },
    [resetValue],
  );

  const onBlurHandler = useCallback(
    (event: FocusEvent<HTMLInputElement>) => {
      isTyping.current = false;
      if (ignoreChange.current) {
        ignoreChange.current = false;
        return;
      }
      validateAndSubmit((event.target as HTMLInputElement).value);
    },
    [validateAndSubmit],
  );

  useEffect(() => {
    // a new time from the server does not replace what the user is typing
    if (isTyping.current) return;
    resetValue();
  }, [resetValue]);

  // a time which changes under the cursor stays selected, so typing still replaces it
  useLayoutEffect(() => {
    if (!isTyping.current && document.activeElement === inputRef.current) inputRef.current?.select();
  }, [value]);

  return (
    <Input
      id={id}
      disabled={disabled}
      ref={inputRef}
      data-testid={`time-input-${name}`}
      className={cx([style.timeInput, delayed && style.delayed, className])}
      placeholder={placeholder}
      onFocus={handleFocus}
      onChange={(event) => {
        isTyping.current = true;
        setValue(event.target.value);
      }}
      onBlur={onBlurHandler}
      onKeyDown={onKeyDownHandler}
      value={value}
      maxLength={formatAs12Hr ? 11 : 8}
      style={{
        textAlign: align,
        width: formatAs12Hr ? '7.5em' : '6.5em',
      }}
    />
  );
}

function formatFieldTime(time: MaybeNumber | undefined, shouldFormat?: boolean): string {
  if (time === null) return '';
  if (typeof time !== 'number' || isNaN(time)) return '00:00:00';
  return shouldFormat ? formatTime(time) : millisToString(time);
}
