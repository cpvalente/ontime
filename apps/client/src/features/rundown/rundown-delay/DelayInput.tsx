import { KeyboardEvent, useEffect, useRef, useState } from 'react';

import Input from '../../../common/components/input/input/Input';
import { useEntryActionsContext } from '../../../common/context/EntryActionsContext';
import { formatDelay, parseDelay } from './delay.utils';

import fieldStyle from '../common/RowField.module.scss';

interface DelayInputProps {
  delayId: string;
  duration: number;
}

/** Lies over the value of the row, a minus sign brings the events forward */
export default function DelayInput({ delayId, duration }: DelayInputProps) {
  const { updateEntry } = useEntryActionsContext();
  const [value, setValue] = useState(() => formatDelay(duration));
  // leaving with Escape also blurs, which must not save
  const isCancelling = useRef(false);

  // follow changes from other clients
  useEffect(() => setValue(formatDelay(duration)), [duration]);

  const handleBlur = () => {
    const newDuration = isCancelling.current ? null : parseDelay(value);
    isCancelling.current = false;
    setValue(formatDelay(newDuration ?? duration));
    if (newDuration !== null && newDuration !== duration) updateEntry({ id: delayId, duration: newDuration });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    isCancelling.current = event.key === 'Escape';
    // leaving the field is what saves
    event.currentTarget.blur();
  };

  return (
    <Input
      data-testid='delay-input'
      aria-label='Delay'
      className={fieldStyle.timeField}
      onFocus={(event) => event.target.select()}
      onChange={(event) => setValue(event.target.value)}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      value={value}
      maxLength={10}
    />
  );
}
