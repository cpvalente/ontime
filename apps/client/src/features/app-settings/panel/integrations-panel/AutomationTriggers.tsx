import { useQueryClient } from '@tanstack/react-query';
import { TimerLifeCycle } from 'ontime-types';
import { type PropsWithChildren, useMemo, useState } from 'react';
import { IoAdd, IoList, IoTrash } from 'react-icons/io5';

import { getRundownQueryKey } from '../../../../common/api/constants';
import { putEditEntry } from '../../../../common/api/rundown';
import { maybeAxiosError } from '../../../../common/api/utils';
import Button from '../../../../common/components/buttons/Button';
import IconButton from '../../../../common/components/buttons/IconButton';
import Checkbox from '../../../../common/components/checkbox/Checkbox';
import Select from '../../../../common/components/select/Select';
import Tooltip from '../../../../common/components/tooltip/Tooltip';
import { useLoadedRundown } from '../../../../common/hooks-query/useLoadedRundown';
import * as Panel from '../../panel-utils/PanelUtils';
import { cycles, findEventsUsingAutomation, type TriggerRow } from './automationUtils';

import style from './AutomationForm.module.scss';

const eventsHelp =
  'Events start this automation from their own automations, each with its own lifecycle. This row lists the events in the loaded rundown.';

interface AutomationTriggersProps {
  /** unset while creating, no event can use the automation yet */
  automationId?: string;
  rows: Array<TriggerRow & { key: string }>;
  repeatedRows: Set<number>;
  onAdd: () => void;
  onRemove: (index: number) => void;
  onCycleChange: (index: number, cycle: TimerLifeCycle) => void;
  onSkipOnResumeChange: (index: number, skipOnResume: boolean) => void;
}

export default function AutomationTriggers({
  automationId,
  rows,
  repeatedRows,
  onAdd,
  onRemove,
  onCycleChange,
  onSkipOnResumeChange,
}: AutomationTriggersProps) {
  return (
    <section className={style.section}>
      <div className={style.sectionHeader}>
        <SectionLabel text='What starts this automation. Triggers belong to this automation only.'>
          Trigger
        </SectionLabel>
      </div>

      {/* the blank side panel keeps the rows as wide as the filter and action rows */}
      <div className={style.sideContainer}>
        <div className={style.sideLayout}>
          <div className={style.sideMain}>
            <div className={style.triggerList}>
              {rows.map((row, index) => (
                <div key={row.key} className={style.triggerRow}>
                  <Select
                    value={row.cycle}
                    onValueChange={(value) => {
                      if (value === null) return;
                      onCycleChange(index, value as TimerLifeCycle);
                    }}
                    options={cycles}
                    aria-label='Trigger lifecycle'
                  />
                  {row.cycle === TimerLifeCycle.onStart && (
                    <label className={style.inlineCheckbox}>
                      <Checkbox
                        checked={row.skipOnResume}
                        onCheckedChange={(checked) => onSkipOnResumeChange(index, checked)}
                      />
                      Skip when resuming from pause
                    </label>
                  )}
                  {repeatedRows.has(index) && <Panel.Error>This lifecycle is already a trigger</Panel.Error>}
                  <IconButton
                    className={style.rowEnd}
                    variant='ghosted-destructive'
                    aria-label='Remove trigger'
                    onClick={() => onRemove(index)}
                  >
                    <IoTrash />
                  </IconButton>
                </div>
              ))}
              <EventTriggersRow automationId={automationId} />
            </div>

            <div>
              <Button variant='ghosted' onClick={onAdd}>
                <IoAdd /> Add trigger
              </Button>
            </div>
          </div>
          <div className={style.side} aria-hidden />
        </div>
      </div>
    </section>
  );
}

function EventTriggersRow({ automationId }: { automationId?: string }) {
  const queryClient = useQueryClient();
  const { data: rundown } = useLoadedRundown();
  const [isRemoving, setIsRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string>();

  const events = useMemo(
    () => (automationId ? findEventsUsingAutomation(rundown, automationId) : []),
    [rundown, automationId],
  );

  const handleRemoveFromEvents = async () => {
    if (!automationId) return;
    setIsRemoving(true);
    setRemoveError(undefined);
    try {
      for (const event of events) {
        await putEditEntry(rundown.id, {
          id: event.id,
          triggers: event.triggers.filter((trigger) => trigger.automationId !== automationId),
        });
      }
    } catch (error) {
      setRemoveError(maybeAxiosError(error));
    } finally {
      setIsRemoving(false);
      await queryClient.invalidateQueries({ queryKey: getRundownQueryKey(rundown.id) });
    }
  };

  return (
    <div className={style.eventsRow}>
      <Tooltip text={eventsHelp} render={<span tabIndex={0} className={style.eventsLabel} />}>
        <IoList /> From events
      </Tooltip>
      <span className={style.eventsSummary}>
        {events.length === 0
          ? 'Not used by any event in this rundown'
          : `Used by ${events.length} ${events.length === 1 ? 'event' : 'events'}: ${events
              .map((event) => [event.cue, event.title].filter(Boolean).join(' '))
              .join(', ')}`}
      </span>
      <span className={style.rowEnd}>
        {events.length > 0 && (
          <Button variant='ghosted-white' onClick={handleRemoveFromEvents} loading={isRemoving}>
            Remove from all events
          </Button>
        )}
      </span>
      {removeError && <Panel.Error className={style.fullRow}>{removeError}</Panel.Error>}
    </div>
  );
}

/** A section heading which explains the section on hover or focus */
export function SectionLabel({ text, children }: PropsWithChildren<{ text: string }>) {
  return (
    <Tooltip text={text} render={<span tabIndex={0} className={style.sectionLabel} />}>
      {children}
    </Tooltip>
  );
}
