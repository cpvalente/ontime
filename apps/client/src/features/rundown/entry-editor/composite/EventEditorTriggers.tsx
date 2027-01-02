import { AutomationTrigger, TimerLifeCycle } from 'ontime-types';
import { generateId } from 'ontime-utils';
import { IoAdd, IoTrash } from 'react-icons/io5';

import Button from '../../../../common/components/buttons/Button';
import IconButton from '../../../../common/components/buttons/IconButton';
import Help from '../../../../common/components/help/Help';
import Select from '../../../../common/components/select/Select';
import { getLifecycleLabel } from '../../../../common/constants/timerLifecycle';
import { useEntryActionsContext } from '../../../../common/context/EntryActionsContext';
import useAutomationSettings from '../../../../common/hooks-query/useAutomationSettings';
import { eventTriggerOptions } from './eventTrigger.constants';

import style from './EventEditorTriggers.module.scss';

interface EventEditorTriggersProps {
  eventId: string;
  triggers: AutomationTrigger[];
}

export default function EventEditorTriggers({ triggers, eventId }: EventEditorTriggersProps) {
  const { data: automationSettings, status: automationStatus } = useAutomationSettings();
  const { updateEntry } = useEntryActionsContext();
  const automationsEnabled = automationStatus === 'pending' ? undefined : automationSettings.enabledAutomations;

  const allAutomationOptions = Object.values(automationSettings.automations).map(({ id, title }) => ({
    value: id,
    label: title,
  }));
  const hasAutomationOptions = allAutomationOptions.length > 0;
  const triggerOptions = eventTriggerOptions.map((cycle) => ({ value: cycle, label: getLifecycleLabel(cycle) }));

  const duplicateIds = new Set<string>();
  const seen = new Map<string, string>();
  for (const trigger of triggers) {
    const key = `${trigger.cycle}:${trigger.automationId}`;
    if (seen.has(key)) {
      duplicateIds.add(trigger.id);
    } else {
      seen.set(key, trigger.id);
    }
  }

  const handleAdd = () => {
    if (!hasAutomationOptions) return;
    updateEntry({
      id: eventId,
      triggers: [
        ...triggers,
        // saved before the user picks a cycle, so it must not run on the event loaded now
        { id: generateId(), cycle: TimerLifeCycle.onFinish, automationId: allAutomationOptions[0].value },
      ],
    });
  };

  const handleDelete = (triggerId: string) => {
    updateEntry({ id: eventId, triggers: triggers.filter((t) => t.id !== triggerId) });
  };

  const updateTrigger = (triggerId: string, patch: Partial<AutomationTrigger>) => {
    updateEntry({ id: eventId, triggers: triggers.map((t) => (t.id === triggerId ? { ...t, ...patch } : t)) });
  };

  return (
    <div className={style.triggers}>
      {automationsEnabled === false && (
        <Help>Automations are disabled. Event triggers stay configured, but they will not run until enabled.</Help>
      )}
      {automationsEnabled && !hasAutomationOptions && (
        <Help>No automations available. Create an automation before attaching it to this event.</Help>
      )}
      {triggers.length > 0 && (
        <div className={style.triggerList}>
          {triggers.map((trigger) => {
            const isMissing = !Object.hasOwn(automationSettings.automations, trigger.automationId);
            const isDuplicate = duplicateIds.has(trigger.id);
            const lifecycleOptions = isDuplicate
              ? triggerOptions.map((opt) => (opt.value === trigger.cycle ? { ...opt, label: `${opt.label} *` } : opt))
              : triggerOptions;
            let automationOptions = isDuplicate
              ? allAutomationOptions.map((opt) =>
                  opt.value === trigger.automationId ? { ...opt, label: `${opt.label} *` } : opt,
                )
              : allAutomationOptions;
            if (isMissing)
              automationOptions = [...automationOptions, { value: trigger.automationId, label: 'Missing automation' }];
            return (
              <div key={trigger.id} className={style.trigger} data-duplicate={isDuplicate || undefined}>
                <Select
                  value={trigger.cycle}
                  onValueChange={(value) => {
                    if (value !== null) updateTrigger(trigger.id, { cycle: value });
                  }}
                  options={lifecycleOptions}
                />
                <Select
                  value={trigger.automationId}
                  onValueChange={(value) => {
                    if (value !== null) updateTrigger(trigger.id, { automationId: value });
                  }}
                  options={automationOptions}
                />
                <IconButton
                  variant='ghosted-destructive'
                  size='small'
                  aria-label='Remove automation'
                  onClick={() => handleDelete(trigger.id)}
                >
                  <IoTrash />
                </IconButton>
              </div>
            );
          })}
        </div>
      )}
      {duplicateIds.size > 0 && (
        <span className={style.duplicateMessage}>
          * Duplicate combinations will only fire once per lifecycle event.
        </span>
      )}
      {hasAutomationOptions && (
        <Button variant='ghosted' size='small' className={style.add} onClick={handleAdd}>
          <IoAdd /> Add automation
        </Button>
      )}
    </div>
  );
}
