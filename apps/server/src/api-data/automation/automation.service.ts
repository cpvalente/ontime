import {
  type AutomationId,
  type AutomationOutput,
  type AutomationUsage,
  LogOrigin,
  RefetchKey,
  type RundownId,
  type RuntimeStore,
  TimerLifeCycle,
  isHTTPOutput,
  isOSCOutput,
  isOntimeAction,
} from 'ontime-types';
import { testConditions } from 'ontime-utils';

import { getDataProvider } from '../../classes/data-provider/DataProvider.js';
import { type Change, onChange } from '../../services/change-service/change.service.js';
import { isOntimeCloud } from '../../setup/environment.js';
import { eventStore } from '../../stores/EventStore.js';
import * as logger from '../logs/logs.service.js';
import * as automationDao from './automation.dao.js';
import { emitHTTP } from './clients/http.client.js';
import { toOntimeAction } from './clients/ontime.client.js';
import { emitOSC } from './clients/osc.client.js';
import {
  type AutomationState,
  type AutomationsByCycle,
  type RundownUsage,
  collectRundownUsage,
  groupByCycle,
  toAutomationState,
} from './utils/automation.utils.js';

/** cycles which fire every second, logging each of their sends would bury every other entry */
const periodicCycles = new Set<TimerLifeCycle>([TimerLifeCycle.onUpdate, TimerLifeCycle.onClock]);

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
 */
export function triggerAutomations(cycle: TimerLifeCycle, carried: Partial<RuntimeStore> = {}) {
  if (!automationDao.getAutomationsEnabled()) return;

  const store = toAutomationState({ ...eventStore.poll(), ...carried });

  // a set, so an automation which appears multiple times on one lifecycle fires once
  const automationIds = new Set(automationsByCycle.get(cycle));
  for (const trigger of store.eventNow?.triggers ?? []) {
    if (trigger.cycle === cycle) automationIds.add(trigger.automationId);
  }

  const automations = automationDao.getAutomations();

  const shouldLog = !periodicCycles.has(cycle);
  for (const automationId of automationIds) {
    const automation = automations[automationId];
    if (!automation) continue;

    const availableOutputs = automation.outputs.filter(isAvailable);
    if (availableOutputs.length === 0) continue;

    if (testConditions(automation.filter.conditions, automation.filter.rule, store)) {
      if (shouldLog) {
        logger.info(LogOrigin.Automation, 'Automation sent', { title: automation.title, trigger: cycle });
      }
      send(availableOutputs, store);
    } else if (shouldLog) {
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
 * Returns a boolean indicating whether a message was sent
 */
function send(output: AutomationOutput[], store: AutomationState) {
  output.forEach((payload) => {
    if (isOSCOutput(payload)) {
      emitOSC(payload, store);
    } else if (isHTTPOutput(payload)) {
      emitHTTP(payload, store);
    } else if (isOntimeAction(payload)) {
      toOntimeAction(payload, store);
    } else {
      logger.warning(LogOrigin.Automation, 'Automation output skipped', { reason: 'unknown-type' });
    }
  });
}

/** the automations each lifecycle starts, kept in step with the stored automations */
let automationsByCycle: AutomationsByCycle = new Map();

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
  automationsByCycle = groupByCycle(automationDao.getAutomations());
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
      if (!eventList.length) continue;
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
