import {
  Automation,
  AutomationDTO,
  AutomationOutput,
  AutomationUsage,
  CustomFields,
  FilterCondition,
  FilterRule,
  isOntimeEvent,
  OntimeEvent,
  Rundown,
  TimerLifeCycle,
} from 'ontime-types';
import type { KeyboardEvent } from 'react';

import { lifecycleLabels } from '../../../../common/constants/timerLifecycle';

type CycleLabel = {
  label: string;
  value: TimerLifeCycle;
};

export const cycles: CycleLabel[] = [
  { label: lifecycleLabels.onLoad, value: TimerLifeCycle.onLoad },
  { label: lifecycleLabels.onStart, value: TimerLifeCycle.onStart },
  { label: lifecycleLabels.onPause, value: TimerLifeCycle.onPause },
  { label: lifecycleLabels.onPlay, value: TimerLifeCycle.onPlay },
  { label: lifecycleLabels.onStop, value: TimerLifeCycle.onStop },
  { label: lifecycleLabels.onClock, value: TimerLifeCycle.onClock },
  { label: lifecycleLabels.onUpdate, value: TimerLifeCycle.onUpdate },
  { label: lifecycleLabels.onFinish, value: TimerLifeCycle.onFinish },
  { label: lifecycleLabels.onWarning, value: TimerLifeCycle.onWarning },
  { label: lifecycleLabels.onDanger, value: TimerLifeCycle.onDanger },
];

export type OutputErrors = Partial<Record<string, { message?: string }>>;

export const operators: Array<{ value: FilterCondition['operator']; label: string }> = [
  { value: 'equals', label: 'equals' },
  { value: 'not_equals', label: 'does not equal' },
  { value: 'contains', label: 'contains' },
  { value: 'not_contains', label: 'does not contain' },
  { value: 'greater_than', label: 'is greater than' },
  { value: 'less_than', label: 'is less than' },
];

/**
 * We use this guard to find out if the form is receiving an existing automation or creating a DTO
 * We do this by checking whether an ID has been generated
 */
export function isAutomation(automation: AutomationDTO | Automation): automation is Automation {
  return Object.hasOwn(automation, 'id');
}

const staticSelectProperties = [
  { value: null, label: 'Select field' },
  { value: 'eventNow.id', label: 'ID' },
  { value: 'eventNow.title', label: 'Title' },
  { value: 'eventNow.cue', label: 'Cue' },
  { value: 'eventNow.countToEnd', label: 'Count to end' },
  { value: 'eventNow.note', label: 'Note' },
  { value: 'eventNow.colour', label: 'Colour' },
];

const staticNextSelectProperties = [
  { value: 'eventNext.id', label: 'Next ID' },
  { value: 'eventNext.title', label: 'Next title' },
  { value: 'eventNext.cue', label: 'Next cue' },
];

type SelectableField = {
  value: string | null; // string encodes path in runtime state object
  label: string;
};

export function makeFieldList(customFields: CustomFields): SelectableField[] {
  return [
    ...staticSelectProperties,
    ...customFields.map(({ key, label }) => ({
      value: `eventNow.custom.${key}`,
      label: `Custom: ${label}`,
    })),
    ...staticNextSelectProperties,
    ...customFields.map(({ key, label }) => ({
      value: `eventNext.custom.${key}`,
      label: `Next custom: ${label}`,
    })),
    { value: 'rundown.selectedEventIndex', label: 'Event index (from 0)' },
  ];
}

/** The automation as the editor holds it, a flat shape so the output forms keep their field paths */
export type AutomationFormValues = {
  title: string;
  triggers: TriggerRow[];
  filterRule: FilterRule;
  filters: FilterCondition[];
  outputs: AutomationOutput[];
};

/** useFieldArray only holds objects */
export type TriggerRow = { cycle: TimerLifeCycle };

export function toFormValues(automation: Automation | AutomationDTO): AutomationFormValues {
  return {
    title: automation.title,
    triggers: automation.triggers.map((cycle) => ({ cycle })),
    filterRule: automation.filter.rule,
    // an imported condition can be null, as an object it gets a row where it can be fixed or removed
    filters: automation.filter.conditions.map((condition) => ({ ...condition })),
    outputs: automation.outputs,
  };
}

export function toAutomationDTO(values: AutomationFormValues): AutomationDTO {
  return {
    title: values.title,
    triggers: values.triggers.map(({ cycle }) => cycle),
    filter: { rule: values.filterRule, conditions: values.filters },
    outputs: values.outputs,
  };
}

/** Indexes of rows which repeat a lifecycle of an earlier row */
export function findRepeatedCycles(rows: TriggerRow[]): Set<number> {
  const seen = new Set<TimerLifeCycle>();
  const repeated = new Set<number>();
  for (const [index, row] of rows.entries()) {
    if (seen.has(row.cycle)) repeated.add(index);
    seen.add(row.cycle);
  }
  return repeated;
}

/** Counts the events which start an automation, in the loaded rundown and in all the others */
export function countEventUsage(usage: AutomationUsage, loadedRundownId: string) {
  let loaded = 0;
  let unloaded = 0;
  for (const { rundownId, eventCount } of usage) {
    if (rundownId === loadedRundownId) loaded += eventCount;
    else unloaded += eventCount;
  }
  return { loaded, unloaded };
}

/** Events in rundown order which trigger the automation themselves */
export function findEventsUsingAutomation(rundown: Rundown, automationId: string): OntimeEvent[] {
  return rundown.flatOrder
    .map((entryId) => rundown.entries[entryId])
    .filter(
      (entry): entry is OntimeEvent =>
        isOntimeEvent(entry) && entry.triggers.some((trigger) => trigger.automationId === automationId),
    );
}

/** Enter in a text field leaves the field, it would otherwise submit the form, which only its button does */
export function exitFieldOnEnter(event: KeyboardEvent<HTMLFormElement>) {
  // prevented when enter picked a suggestion
  if (event.key !== 'Enter' || event.defaultPrevented || !(event.target instanceof HTMLInputElement)) return;
  event.preventDefault();
  event.target.blur();
}
