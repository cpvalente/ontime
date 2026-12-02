import {
  Automation,
  AutomationDTO,
  AutomationFilter,
  AutomationOutput,
  AutomationTrigger,
  CustomFields,
  FilterCondition,
  FilterRule,
  isOntimeEvent,
  OntimeEvent,
  Rundown,
  TimerLifeCycle,
} from 'ontime-types';

import { lifecycleLabels } from '../../../../common/constants/timerLifecycle';

type CycleLabel = {
  label: string;
  value: TimerLifeCycle;
};

export const cycles: CycleLabel[] = [
  { label: lifecycleLabels.onLoad, value: TimerLifeCycle.onLoad },
  { label: lifecycleLabels.onStart, value: TimerLifeCycle.onStart },
  { label: lifecycleLabels.onPause, value: TimerLifeCycle.onPause },
  { label: lifecycleLabels.onStop, value: TimerLifeCycle.onStop },
  { label: lifecycleLabels.onClock, value: TimerLifeCycle.onClock },
  { label: lifecycleLabels.onUpdate, value: TimerLifeCycle.onUpdate },
  { label: lifecycleLabels.onFinish, value: TimerLifeCycle.onFinish },
  { label: lifecycleLabels.onWarning, value: TimerLifeCycle.onWarning },
  { label: lifecycleLabels.onDanger, value: TimerLifeCycle.onDanger },
];

export type OutputErrors = Partial<Record<string, { message?: string }>>;

export const operators: Array<{ value: AutomationFilter['operator']; label: string }> = [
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
  { value: 'eventNext.title', label: 'Next Title' },
  { value: 'eventNext.cue', label: 'Next Cue' },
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
    // TODO: added for the reset offset recipe, decide whether every automation should offer it as a filter
    { value: 'rundown.selectedEventIndex', label: 'Event index (from 0)' },
  ];
}

/** The automation as the editor holds it, a flat shape so the output forms keep their field paths */
export type AutomationFormValues = {
  title: string;
  triggers: TriggerRow[];
  /** set while the automation uses a shared filter, the conditions below are then unused */
  filterId: string | null;
  filterRule: FilterRule;
  filters: FilterCondition[];
  /** set while the automation uses a shared action, the outputs below are then unused */
  actionId: string | null;
  outputs: AutomationOutput[];
};

export type TriggerRow = {
  cycle: TimerLifeCycle;
  /** only read on start */
  skipOnResume: boolean;
};

export function toFormValues(automation: Automation | AutomationDTO): AutomationFormValues {
  const { filter, action } = automation;
  return {
    title: automation.title,
    triggers: automation.triggers.map((trigger) => ({
      cycle: trigger.cycle,
      skipOnResume: trigger.cycle === TimerLifeCycle.onStart && trigger.skipOnResume,
    })),
    filterId: filter.type === 'shared' ? filter.filterId : null,
    filterRule: filter.type === 'local' ? filter.filter.rule : 'all',
    filters: filter.type === 'local' ? filter.filter.conditions : [],
    actionId: action.type === 'shared' ? action.actionId : null,
    outputs: action.type === 'local' ? action.outputs : [],
  };
}

/** Leaves out the recipe, an automation saved from the editor is a regular one */
export function toAutomationDTO(values: AutomationFormValues): AutomationDTO {
  return {
    title: values.title,
    triggers: values.triggers.map(toAutomationTrigger),
    filter:
      values.filterId === null
        ? { type: 'local', filter: { rule: values.filterRule, conditions: values.filters } }
        : { type: 'shared', filterId: values.filterId },
    action:
      values.actionId === null
        ? { type: 'local', outputs: values.outputs }
        : { type: 'shared', actionId: values.actionId },
  };
}

export function toAutomationTrigger({ cycle, skipOnResume }: TriggerRow): AutomationTrigger {
  return cycle === TimerLifeCycle.onStart ? { cycle, skipOnResume } : { cycle };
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

/** Events in rundown order which trigger the automation themselves */
export function findEventsUsingAutomation(rundown: Rundown, automationId: string): OntimeEvent[] {
  return rundown.flatOrder
    .map((entryId) => rundown.entries[entryId])
    .filter(
      (entry): entry is OntimeEvent =>
        isOntimeEvent(entry) && entry.triggers.some((trigger) => trigger.automationId === automationId),
    );
}
