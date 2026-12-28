import {
  AutomationId,
  EntryId,
  NormalisedAutomation,
  Offset,
  Rundown,
  RuntimeStore,
  TimerLifeCycle,
  isOntimeEvent,
} from 'ontime-types';
import { splitWhitespace } from 'ontime-utils';
import type { OscArgInput, OscArgOrArrayInput } from 'osc-min';
import type { DeepReadonly } from 'ts-essentials';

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

/** Ids of the automations each lifecycle starts */
export type AutomationsByCycle = Map<TimerLifeCycle, Set<AutomationId>>;

export function groupByCycle(automations: DeepReadonly<NormalisedAutomation>): AutomationsByCycle {
  const byCycle: AutomationsByCycle = new Map();
  for (const { id, triggers } of Object.values(automations)) {
    for (const cycle of triggers) {
      const automationIds = byCycle.get(cycle);
      if (!automationIds) {
        byCycle.set(cycle, new Set([id]));
      } else {
        automationIds.add(id);
      }
    }
  }
  return byCycle;
}

/** The events of a rundown which start each automation, by automation id */
export type RundownUsage = { title: string; automations: Map<AutomationId, EntryId[]> };

export function collectRundownUsage(rundown: Readonly<Rundown>): RundownUsage {
  const usage: RundownUsage['automations'] = new Map();
  for (const entry of Object.values(rundown.entries)) {
    if (!isOntimeEvent(entry)) continue;
    // an event can start the same automation on several lifecycles
    const automationIds = new Set(entry.triggers?.map(({ automationId }) => automationId));
    for (const automationId of automationIds) {
      const automationUsage = usage.get(automationId);
      if (!automationUsage) {
        usage.set(automationId, [entry.id]);
      } else {
        automationUsage.push(entry.id);
      }
    }
  }
  const { title } = rundown;
  return { title, automations: usage };
}
