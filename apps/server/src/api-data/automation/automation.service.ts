import {
  type AutomationId,
  type AutomationOutput,
  type AutomationUsage,
  type EntryId,
  type Instant,
  LogOrigin,
  RefetchKey,
  type Rundown,
  type RundownId,
  type RuntimeStore,
  TimerLifeCycle,
  isHTTPOutput,
  isOSCOutput,
  isOntimeAction,
  isOntimeEvent,
} from 'ontime-types';
import { testConditions } from 'ontime-utils';

import { getDataProvider } from '../../classes/data-provider/DataProvider.js';
import { type Change, onChange } from '../../services/change-service/change.service.js';
import { isOntimeCloud } from '../../setup/environment.js';
import { eventStore } from '../../stores/EventStore.js';
import * as logger from '../logs/logs.service.js';
import { removeAutomationTriggers } from '../rundown/rundown.service.js';
import * as automationDao from './automation.dao.js';
import { AutomationUsedByEventError } from './automation.errors.js';
import { type AutomationState, toAutomationState } from './automation.state.js';
import { emitHTTP } from './clients/http.client.js';
import { toOntimeAction } from './clients/ontime.client.js';
import { emitOSC } from './clients/osc.client.js';

let stopListening: (() => void) | undefined;

/**
 * Reads the loaded project and follows its changes, until shutdown
 */
export function initAutomations() {
  stopListening?.();
  updateAutomations();
  updateUsage();
  stopListening = onChange(handleChange);
}

export function shutdownAutomations() {
  stopListening?.();
  stopListening = undefined;
}

/**
 * Exposes a method for triggering actions based on a TimerLifeCycle event
 * @param carried - store keys as they were when the cycle happened, laid over the store read on delivery
 * @param finishedAt - when the event ended, on finish only, so the next event follows on without a gap
 */
export function triggerAutomations(cycle: TimerLifeCycle, carried: Partial<RuntimeStore> = {}, finishedAt?: Instant) {
  if (!automationDao.getAutomationsEnabled()) return;

  const store = toAutomationState({ ...eventStore.poll(), ...carried });

  // a set, so an automation which appears multiple times on one lifecycle fires once
  const automationIds = new Set(automationsByCycle.get(cycle));
  for (const trigger of store.eventNow?.triggers ?? []) {
    if (trigger.cycle === cycle) automationIds.add(trigger.automationId);
  }

  const automations = automationDao.getAutomations();

  for (const automationId of automationIds) {
    const automation = automations[automationId];
    if (!automation) continue;

    const availableOutputs = automation.outputs.filter(isAvailable);
    if (availableOutputs.length === 0) continue;

    if (testConditions(automation.filter.conditions, automation.filter.rule, store)) {
      logger.info(LogOrigin.Automation, 'Automation sent', { title: automation.title, trigger: cycle });
      send(availableOutputs, store, finishedAt);
    } else {
      logger.info(LogOrigin.Automation, 'Automation skipped', {
        reason: 'filters',
        title: automation.title,
        trigger: cycle,
      });
    }
  }
}

/**
 * Exposes a method for bypassing the condition check and testing the sending of an output
 */
export function testOutput(payload: AutomationOutput) {
  const store = toAutomationState(eventStore.poll());
  send([payload].filter(isAvailable), store);
}

/** OSC is always disabled in Ontime Cloud */
function isAvailable(output: AutomationOutput): boolean {
  return !(isOntimeCloud && isOSCOutput(output));
}

/**
 * Handles preparing and sending of the data
 */
function send(output: AutomationOutput[], store: AutomationState, finishedAt?: Instant): void {
  output.forEach((payload) => {
    if (isOSCOutput(payload)) {
      emitOSC(payload, store);
    } else if (isHTTPOutput(payload)) {
      emitHTTP(payload, store);
    } else if (isOntimeAction(payload)) {
      toOntimeAction(payload, store, finishedAt);
    } else {
      logger.warning(LogOrigin.Automation, 'Automation output skipped', { reason: 'unknown-type' });
    }
  });
}

/**
 * Deletes an automation, and its triggers in the events when asked to
 * @throws AutomationUsedByEventError if events use the automation and their triggers are to be kept
 */
export async function deleteAutomation(automationId: AutomationId, removeFromEvents: boolean): Promise<void> {
  const usage = totalUsage.get(automationId);
  if (usage && !removeFromEvents) {
    const { rundownId, eventCount, title } = usage[0];
    throw new AutomationUsedByEventError(rundownId, title, eventCount);
  }
  if (usage) await deleteAutomationTriggers(automationId);
  await automationDao.deleteAutomation(automationId);
}

/**
 * Removes the automation from the events of the given rundown, or of all of them
 */
export async function deleteAutomationTriggers(automationId: AutomationId, rundownId?: RundownId): Promise<void> {
  const usedIn = (totalUsage.get(automationId) ?? []).map((usage) => usage.rundownId);
  const rundownIds = rundownId === undefined ? usedIn : usedIn.filter((id) => id === rundownId);
  await removeAutomationTriggers(automationId, rundownIds);
}

/** the automations each lifecycle starts, kept in step with the stored automations */
let automationsByCycle = new Map<TimerLifeCycle, Set<AutomationId>>();

/** The events of a rundown which start each automation, by automation id */
type RundownUsage = { title: string; automations: Map<AutomationId, EntryId[]> };

let usageByRundown = new Map<RundownId, RundownUsage>();
let totalUsage = new Map<AutomationId, AutomationUsage>();

function handleChange({ target, rundownId }: Change) {
  if (target === RefetchKey.Automation || target === RefetchKey.All) {
    updateAutomations();
  }
  if (target === RefetchKey.Rundown || target === RefetchKey.ProjectRundowns || target === RefetchKey.All) {
    updateUsage(rundownId);
  }
}

function updateAutomations() {
  automationsByCycle = new Map();
  for (const { id, triggers } of Object.values(automationDao.getAutomations())) {
    for (const cycle of triggers) {
      const automationIds = automationsByCycle.get(cycle);
      if (!automationIds) {
        automationsByCycle.set(cycle, new Set([id]));
      } else {
        automationIds.add(id);
      }
    }
  }
}

function collectRundownUsage(rundown: Readonly<Rundown>): RundownUsage {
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

/** Reads the given rundown, or all of them */
function updateUsage(rundownId?: string) {
  const rundowns = getDataProvider().getProjectRundowns();
  // the project can switch while an edit is saved, its rundown is then not in the new project
  if (rundownId !== undefined && Object.hasOwn(rundowns, rundownId)) {
    const automationUsage = collectRundownUsage(rundowns[rundownId]);
    usageByRundown.set(rundownId, automationUsage);
  } else {
    usageByRundown = new Map(Object.entries(rundowns).map(([id, rundown]) => [id, collectRundownUsage(rundown)]));
  }

  totalUsage = new Map<AutomationId, AutomationUsage>();
  for (const [rundownId, { automations, title }] of usageByRundown) {
    for (const [automationId, eventList] of automations) {
      const rundownUsage = { rundownId, title, eventCount: eventList.length };
      const automationUsage = totalUsage.get(automationId);
      if (!automationUsage) {
        totalUsage.set(automationId, [rundownUsage]);
      } else {
        automationUsage.push(rundownUsage);
      }
    }
  }
}

/**
 * Counts the events of each rundown which start an automation, automations no event starts are left out
 */
export function getAllAutomationEventUsage(): Record<AutomationId, AutomationUsage> {
  return Object.fromEntries(totalUsage);
}

/**
 * Counts the events of each rundown which start the automation
 */
export function getAutomationEventUsage(automationId: string) {
  return totalUsage.get(automationId);
}
