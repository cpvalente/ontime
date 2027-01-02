import type { TimerLifeCycle } from 'ontime-types';
import { useMemo } from 'react';
import { IoAdd, IoTrash } from 'react-icons/io5';

import Button from '../../../../common/components/buttons/Button';
import IconButton from '../../../../common/components/buttons/IconButton';
import Select from '../../../../common/components/select/Select';
import { useLoadedRundown } from '../../../../common/hooks-query/useLoadedRundown';
import { useLoadedProjectId } from '../../../../common/hooks-query/useProjectList';
import * as Panel from '../../panel-utils/PanelUtils';
import { cycles, findEventsUsingAutomation, type TriggerRow } from './automationUtils';
import FormSection from './FormSection';
import RemoveFromEvents from './RemoveFromEvents';

import style from './AutomationForm.module.scss';

interface AutomationTriggersProps {
  /** unset while creating, no event can use the automation yet */
  automationId?: string;
  rows: Array<TriggerRow & { key: string }>;
  repeatedRows: Set<number>;
  onAdd: () => void;
  onRemove: (index: number) => void;
  onCycleChange: (index: number, cycle: TimerLifeCycle) => void;
}

export default function AutomationTriggers({
  automationId,
  rows,
  repeatedRows,
  onAdd,
  onRemove,
  onCycleChange,
}: AutomationTriggersProps) {
  return (
    <FormSection
      title='Trigger'
      description='What starts this automation. Events can also start it from their own automations, each with its own lifecycle.'
    >
      <div className={style.sideContainer}>
        <div className={style.sideLayout}>
          <div className={style.sideMain}>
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

            <div className={style.sectionFooter}>
              <Button variant='ghosted' onClick={onAdd}>
                <IoAdd /> Add trigger
              </Button>
            </div>
          </div>
        </div>
      </div>
    </FormSection>
  );
}

function EventTriggersRow({ automationId }: { automationId?: string }) {
  const { data: rundown } = useLoadedRundown();
  const loadedProjectId = useLoadedProjectId();

  const events = useMemo(
    () => (automationId ? findEventsUsingAutomation(rundown, automationId) : []),
    [rundown, automationId],
  );

  return (
    <div className={style.triggerRow}>
      <Panel.Field
        title='From events'
        description={
          events.length === 0
            ? 'Not used by any event in the loaded rundown'
            : `Used by ${events.length} ${events.length === 1 ? 'event' : 'events'} in the loaded rundown: ${events
                .map((event) => [event.cue, event.title].filter(Boolean).join(' '))
                .join(', ')}`
        }
      />
      <span className={style.rowEnd}>
        {automationId && (
          <RemoveFromEvents
            // what it asks is about the loaded rundown, and rundowns of two projects can have the same id
            key={`${loadedProjectId}/${rundown.id}`}
            automationId={automationId}
            loadedRundownId={rundown.id}
          />
        )}
      </span>
    </div>
  );
}
