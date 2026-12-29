import { useQueryClient } from '@tanstack/react-query';
import { OntimeDelay, Rundown } from 'ontime-types';
import { KeyboardEvent, useRef } from 'react';

import { getRundownCacheKey } from '../../../common/api/constants';
import Input from '../../../common/components/input/input/Input';
import { useEntryActionsContext } from '../../../common/context/EntryActionsContext';
import { useRundownScope } from '../../../common/context/RundownScopeContext';
import { formatDelay, parseDelay } from './delay.utils';

import fieldStyle from '../common/RowField.module.scss';

interface DelayInputProps {
  delay: OntimeDelay;
  /** null when the user is not typing, the field follows the changes of other clients then */
  typed: string | null;
  setTyped: (typed: string | null) => void;
  descriptionId: string;
}

/** Lies over the value of the row, a minus sign brings the events forward */
export default function DelayInput({ delay, typed, setTyped, descriptionId }: DelayInputProps) {
  const queryClient = useQueryClient();
  const { deleteEntry, updateEntry } = useEntryActionsContext();
  const { rundownId, selectionStore } = useRundownScope();
  // leaving with Escape also blurs, which must not save
  const isCancelling = useRef(false);

  const handleBlur = () => {
    const duration = isCancelling.current || typed === null ? null : parseDelay(typed);
    isCancelling.current = false;
    setTyped(null);
    if (duration !== null && duration !== delay.duration) updateEntry({ id: delay.id, duration });
  };

  /** A delay without a value has no use, the cursor goes to the entry it was before */
  const remove = () => {
    const { flatOrder = [] } = queryClient.getQueryData<Rundown>(getRundownCacheKey(rundownId)) ?? {};
    const nextId = flatOrder[flatOrder.indexOf(delay.id) + 1];
    deleteEntry([delay.id]);
    if (nextId) selectionStore.getState().select(nextId);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    const isSaving = event.key === 'Enter' && typed !== null;
    const isEmpty = (isSaving ? parseDelay(typed) : delay.duration) === 0;
    isCancelling.current = isEmpty || !isSaving;
    // leaving the field is what saves
    event.currentTarget.blur();
    if (isEmpty) remove();
  };

  return (
    <Input
      data-testid='delay-input'
      aria-label='Delay'
      aria-describedby={descriptionId}
      className={fieldStyle.timeField}
      onFocus={(event) => event.target.select()}
      onChange={(event) => setTyped(event.target.value)}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      value={typed ?? formatDelay(delay.duration)}
      maxLength={12}
    />
  );
}
