import { EntryId, OntimeEvent, SupportedEntry, isOntimeEvent } from 'ontime-types';
import { MILLIS_PER_MINUTE } from 'ontime-utils';
import { FormEvent, useEffect, useState } from 'react';
import { create } from 'zustand';

import Button from '../../../common/components/buttons/Button';
import Dialog from '../../../common/components/dialog/Dialog';
import Input from '../../../common/components/input/input/Input';
import { useEntryActionsContext } from '../../../common/context/EntryActionsContext';
import { useRundownScope } from '../../../common/context/RundownScopeContext';
import useRundown from '../../../common/hooks-query/useRundown';
import { formatDelayedStart, formatRowTime } from '../rundown-event/rundownEvent.utils';
import { formatDelay, getDelayBefore, getDelays, parseDelay } from './delay.utils';

import style from './DelayDialog.module.scss';

const steps = [-5, -1, 1, 5];

/** Announces a delay from an event, so that the crew sees nothing until the value is right */
export default function DelayDialog() {
  const { data } = useRundown();
  const { scopeId } = useRundownScope();
  const { openScopeId, entryId, onClose } = useDelayDialog();

  const event = openScopeId === scopeId && entryId ? data.entries[entryId] : undefined;
  // another client may delete or skip the event, and nobody can delay it then
  const canDelay = isOntimeEvent(event) && !event.skip;
  const isOrphan = openScopeId === scopeId && entryId !== null && !canDelay;
  useEffect(() => {
    // it would open by itself when the event comes back
    if (isOrphan) onClose();
  }, [isOrphan, onClose]);

  if (!canDelay) return null;

  return <DelayForm key={event.id} event={event} rundown={data} onClose={onClose} />;
}

interface DelayFormProps {
  event: OntimeEvent;
  rundown: Pick<ReturnType<typeof useRundown>['data'], 'entries' | 'flatOrder'>;
  onClose: () => void;
}

function DelayForm({ event, rundown, onClose }: DelayFormProps) {
  const { addEntry, updateEntry, deleteEntry } = useEntryActionsContext();
  // delaying from the same event again changes its delay, rather than add another
  const existing = getDelayBefore(event.id, rundown.entries, rundown.flatOrder);
  const existingDuration = existing?.duration ?? 0;
  // until the user changes it, the value follows the changes of other clients
  const [typed, setTyped] = useState<string | null>(null);
  const value = typed ?? formatDelay(existingDuration);

  const duration = typed === null ? existingDuration : parseDelay(typed);
  const previewDelay = (value: number) =>
    getDelays(rundown.entries, rundown.flatOrder, {
      from: existing?.id ?? event.id,
      by: value - existingDuration,
    }).get(event.id) ?? 0;
  const eventDelay = previewDelay(duration ?? existingDuration);
  const isAbsorbed = duration !== null && duration > 0 && eventDelay === 0 && previewDelay(0) === 0;
  const isEmpty = !existing && duration === 0;

  const handleSubmit = (submitEvent: FormEvent) => {
    submitEvent.preventDefault();
    if (duration === null || isEmpty) return;
    if (existing) {
      if (duration === 0) deleteEntry([existing.id]);
      else if (duration !== existing.duration) updateEntry({ id: existing.id, duration });
    } else {
      addEntry({ type: SupportedEntry.Delay, duration }, { before: event.id });
    }
    onClose();
  };

  return (
    <Dialog
      isOpen
      onClose={onClose}
      title={`Delay from ${event.title || event.cue || 'here'}`}
      showCloseButton
      showBackdrop
      bodyElements={
        <form id='delay-form' className={style.form} onSubmit={handleSubmit}>
          <div className={style.amount}>
            <Input
              // the dialog opens to type in it
              autoFocus
              height='large'
              fluid
              aria-label='Delay'
              aria-describedby='delay-hint'
              value={value}
              onFocus={(focusEvent) => focusEvent.target.select()}
              onChange={(changeEvent) => setTyped(changeEvent.target.value)}
              maxLength={10}
            />
            {steps.map((step) => (
              <Button
                key={step}
                type='button'
                size='large'
                aria-label={step < 0 ? `${-step} min earlier` : `${step} min later`}
                onClick={() => setTyped(formatDelay((duration ?? 0) + step * MILLIS_PER_MINUTE))}
              >
                {step < 0 ? step : `+${step}`}
              </Button>
            ))}
          </div>
          <div id='delay-hint' className={style.hint}>
            Changes start times from this event on. Gaps absorb late starts, up to their length. Use a minus sign to
            start earlier.
          </div>
          <div className={style.preview}>
            <span>New start</span>
            {eventDelay === 0 ? (
              <span data-testid='delay-preview'>
                {formatRowTime(event.timeStart)}, {isAbsorbed ? 'the gap absorbs this delay' : 'on plan'}
              </span>
            ) : (
              <span>
                {formatRowTime(event.timeStart)} →{' '}
                <span className={eventDelay < 0 ? style.ahead : style.late} data-testid='delay-preview'>
                  {formatDelayedStart(event.timeStart, eventDelay)}
                </span>
              </span>
            )}
          </div>
        </form>
      }
      footerElements={
        <>
          <Button type='button' variant='subtle-white' onClick={onClose}>
            Cancel
          </Button>
          <Button type='submit' variant='primary' form='delay-form' disabled={duration === null || isEmpty}>
            {existing && duration === 0 ? 'Remove delay' : 'Announce delay'}
          </Button>
        </>
      }
    />
  );
}

interface DelayDialogState {
  /** the scope which opened the dialog, each rundown on screen mounts its own */
  openScopeId: string | null;
  entryId: EntryId | null;
  onOpen: (scopeId: string, entryId: EntryId) => void;
  onClose: () => void;
}

export const useDelayDialog = create<DelayDialogState>()((set) => ({
  openScopeId: null,
  entryId: null,
  onOpen: (scopeId, entryId) => set({ openScopeId: scopeId, entryId }),
  onClose: () => set({ openScopeId: null, entryId: null }),
}));
