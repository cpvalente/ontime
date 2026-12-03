import {
  ActionSource,
  Automation,
  AutomationOutput,
  AutomationUsage,
  AutomationSettings,
  EntryId,
  Filter,
  FilterSource,
  MaybeNumber,
  Offset,
  OntimeAction,
  ProjectRundowns,
  RundownEntries,
  RuntimeStore,
  TimerLifeCycle,
  isOntimeEvent,
  ontimeActionKeyValues,
} from 'ontime-types';
import { getPropertyFromPath, millisToString, removeLeadingZero, splitWhitespace } from 'ontime-utils';
import type { OscArgInput, OscArgOrArrayInput } from 'osc-min';

/** The runtime store with the one offset users see, the offset from the plan stays in the runtime */
export type AutomationState = Omit<RuntimeStore, 'offset'> & {
  offset: Omit<Offset, 'absolute' | 'relative'> & { current: number };
};

export function toAutomationState({ offset, ...store }: RuntimeStore): AutomationState {
  const { relative, expectedGroupEnd, expectedRundownEnd, expectedFlagStart } = offset;
  return { ...store, offset: { current: relative, expectedGroupEnd, expectedRundownEnd, expectedFlagStart } };
}

const hostnameRegex = /^(?=.{1,253}$)[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?(?:\.[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?)*$/i;

export function isHostname(value: string): boolean {
  return hostnameRegex.test(value);
}

export function isOntimeActionAction(value: string): value is OntimeAction['action'] {
  return ontimeActionKeyValues.includes(value);
}

function toOscValue(argString: string): OscArgInput {
  const argAsNum = Number(argString);
  // NOTE: number like: 1 2.0 33333
  if (!Number.isNaN(argAsNum)) {
    return { type: argString.includes('.') ? 'float' : 'integer', value: argAsNum };
  }

  if (argString.startsWith('"') && argString.endsWith('"')) {
    // NOTE: "quoted string"
    return { type: 'string', value: argString.substring(1, argString.length - 1) };
  }

  if (argString === 'TRUE') {
    // NOTE: Boolean true
    return { type: 'true' };
  }

  if (argString === 'FALSE') {
    // NOTE: Boolean false
    return { type: 'false' };
  }

  // NOTE: string
  return { type: 'string', value: argString };
}

export function stringToOSCArgs(argsString: string | undefined): OscArgInput | OscArgOrArrayInput[] | undefined {
  if (typeof argsString === 'undefined' || argsString === '') return;

  const matches = splitWhitespace(argsString);

  if (!matches) return;

  if (matches.length === 1) {
    return toOscValue(matches[0]);
  }

  const parsedArguments: OscArgOrArrayInput[] = matches.map(toOscValue);

  return parsedArguments;
}

// any value inside double curly braces {{val}}
const placeholderRegex = /{{(.*?)}}/g;

/**
 * Parses a templated string to values in a nested object
 */
export function parseTemplateNested(template: string, state: object, humanReadable = quickAliases): string {
  let parsedTemplate = template;
  const matches = Array.from(parsedTemplate.matchAll(placeholderRegex));

  for (const match of matches) {
    const variableName = match[1];
    const variableParts = variableName.split('.');
    let value: string | undefined = undefined;

    if (variableParts[0] === 'human') {
      const lookupKey = variableParts[1];
      if (lookupKey in humanReadable) {
        const newTemplate = `{{${humanReadable[lookupKey].key}}}`;
        const parsed = parseTemplateNested(newTemplate, state, humanReadable);
        value = humanReadable[lookupKey].cb(parsed);
      } else {
        value = undefined;
      }
    } else {
      // we cast to string since this will be used in a string context
      value = getPropertyFromPath(variableName, state) as string;
    }
    if (value !== undefined) {
      parsedTemplate = parsedTemplate.replace(match[0], value);
    }
  }

  return parsedTemplate;
}

/**
 * Handles the specific case where the MaybeNumber is encoded in a string
 * After parsed, the value is formatted to a human-readable string
 */
function formatDisplayFromString(value: string, hideZero = false): string {
  let valueInNumber: MaybeNumber = null;

  // the value will be a string, so we need to convert it to the Maybe type
  if (value !== 'null') {
    const parsedValue = Number(value);
    if (!Number.isNaN(parsedValue)) {
      valueInNumber = parsedValue;
    }
  }
  let formatted = millisToString(valueInNumber, { fallback: hideZero ? '00:00' : '00:00:00' });
  if (hideZero) {
    formatted = removeLeadingZero(formatted);
  }
  return formatted;
}

type AliasesDefinition = Record<string, { key: string; cb: (value: string) => string }>;

/**
 * This object matches some common RuntimeState paths
 * to a function that formats them to a human-readable string
 */
const quickAliases: AliasesDefinition = {
  clock: { key: 'clock', cb: (value: string) => formatDisplayFromString(value) },
  duration: { key: 'timer.duration', cb: (value: string) => formatDisplayFromString(value, true) },
  expectedEnd: {
    key: 'timer.expectedFinish',
    cb: (value: string) => formatDisplayFromString(value),
  },
  runningTimer: {
    key: 'timer.current',
    cb: (value: string) => formatDisplayFromString(value, true),
  },
  elapsedTime: {
    key: 'timer.elapsed',
    cb: (value: string) => formatDisplayFromString(value, true),
  },
  startedAt: { key: 'timer.startedAt', cb: (value: string) => formatDisplayFromString(value) },
};

/**
 * Checks is an automation is used in a rundown
 */
function isAutomationUsedInRundown(
  entries: RundownEntries,
  flatOrder: EntryId[],
  automationId: string,
): EntryId | undefined {
  for (let i = 0; i < flatOrder.length; i++) {
    const eventId = flatOrder[i];
    const entry = entries[eventId];

    // only ontime events can contain triggers
    if (isOntimeEvent(entry) && entry.triggers) {
      for (const trigger of entry.triggers) {
        if (trigger.automationId === automationId) {
          return entry.id;
        }
      }
    }
  }
}

/**
 * Checks if an automation is used in any of the project rundowns
 */
export function isAutomationUsed(
  projectRundowns: ProjectRundowns,
  automationId: string,
): [string, EntryId] | undefined {
  for (const rundownId in projectRundowns) {
    const rundown = projectRundowns[rundownId];
    const usedInEvent = isAutomationUsedInRundown(rundown.entries, rundown.flatOrder, automationId);

    if (usedInEvent) {
      return [rundown.title, usedInEvent];
    }
  }
}

/**
 * Counts the events of each rundown which trigger the automation
 */
export function countAutomationUsage(projectRundowns: ProjectRundowns, automationId: string): AutomationUsage {
  const usage: AutomationUsage = [];
  for (const rundownId in projectRundowns) {
    const { title, entries } = projectRundowns[rundownId];
    let eventCount = 0;
    for (const entry of Object.values(entries)) {
      if (isOntimeEvent(entry) && entry.triggers?.some((trigger) => trigger.automationId === automationId)) {
        eventCount++;
      }
    }
    if (eventCount > 0) usage.push({ rundownId, title, eventCount });
  }
  return usage;
}

/** Automations to check on a lifecycle, derived from the automations and never saved */
export type TriggerIndex = Map<TimerLifeCycle, Array<{ automationId: string; skipOnResume: boolean }>>;

export function buildTriggerIndex(automations: Record<string, Automation>): TriggerIndex {
  const index: TriggerIndex = new Map();
  for (const automation of Object.values(automations)) {
    for (const trigger of automation.triggers) {
      const entries = index.get(trigger.cycle) ?? [];
      const skipOnResume = trigger.cycle === TimerLifeCycle.onStart && trigger.skipOnResume === true;
      entries.push({ automationId: automation.id, skipOnResume });
      index.set(trigger.cycle, entries);
    }
  }
  return index;
}

/** The filter an automation runs, undefined when the shared filter it uses is gone */
export function resolveFilter(source: FilterSource, filters: AutomationSettings['filters']): Filter | undefined {
  if (source.type === 'local') return source.filter;
  return filters[source.filterId];
}

/** The outputs an automation sends, undefined when the shared action it uses is gone */
export function resolveOutputs(
  source: ActionSource,
  actions: AutomationSettings['actions'],
): AutomationOutput[] | undefined {
  if (source.type === 'local') return source.outputs;
  return actions[source.actionId]?.outputs;
}

/** Automations which use a shared filter */
export function findAutomationsUsingFilter(automations: Record<string, Automation>, filterId: string): Automation[] {
  return Object.values(automations).filter(
    (automation) => automation.filter.type === 'shared' && automation.filter.filterId === filterId,
  );
}

/** Automations which use a shared action */
export function findAutomationsUsingAction(automations: Record<string, Automation>, actionId: string): Automation[] {
  return Object.values(automations).filter(
    (automation) => automation.action.type === 'shared' && automation.action.actionId === actionId,
  );
}

type MissingReference = { automationTitle: string; kind: 'filter' | 'action'; id: string };

/** The first shared filter or action an automation uses which is not in the settings */
export function findMissingReference(
  automations: Automation[],
  settings: Pick<AutomationSettings, 'filters' | 'actions'>,
): MissingReference | undefined {
  for (const automation of automations) {
    if (automation.filter.type === 'shared' && !Object.hasOwn(settings.filters, automation.filter.filterId)) {
      return { automationTitle: automation.title, kind: 'filter', id: automation.filter.filterId };
    }
    if (automation.action.type === 'shared' && !Object.hasOwn(settings.actions, automation.action.actionId)) {
      return { automationTitle: automation.title, kind: 'action', id: automation.action.actionId };
    }
  }
  return undefined;
}
