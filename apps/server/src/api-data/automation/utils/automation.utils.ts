import {
  AutomationUsage,
  EntryId,
  Offset,
  ProjectRundowns,
  RundownEntries,
  RuntimeStore,
  isOntimeEvent,
} from 'ontime-types';
import { splitWhitespace } from 'ontime-utils';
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
