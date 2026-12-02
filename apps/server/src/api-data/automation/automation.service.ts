import {
  type AutomationOutput,
  LogOrigin,
  type RuntimeStore,
  TimerLifeCycle,
  isHTTPOutput,
  isOSCOutput,
  isOntimeAction,
} from 'ontime-types';
import { testConditions } from 'ontime-utils';

import { isOntimeCloud } from '../../setup/environment.js';
import { eventStore } from '../../stores/EventStore.js';
import * as logger from '../logs/logs.service.js';
import { getAutomationSettings, getTriggerIndex } from './automation.dao.js';
import { type AutomationState, resolveFilter, resolveOutputs, toAutomationState } from './automation.utils.js';
import { emitHTTP } from './clients/http.client.js';
import { toOntimeAction } from './clients/ontime.client.js';
import { emitOSC } from './clients/osc.client.js';

/** cycles which fire every second, logging each of their sends would bury every other entry */
const periodicCycles = new Set<TimerLifeCycle>([TimerLifeCycle.onUpdate, TimerLifeCycle.onClock]);

/**
 * Exposes a method for triggering actions based on a TimerLifeCycle event
 * @param carried - store keys as they were when the cycle happened, laid over the store read on delivery
 * @param isResume - an onStart which continues the loaded event from a pause
 */
export function triggerAutomations(cycle: TimerLifeCycle, carried: Partial<RuntimeStore> = {}, isResume = false) {
  const settings = getAutomationSettings();
  if (!settings.enabledAutomations) {
    return;
  }
  const store = toAutomationState({ ...eventStore.poll(), ...carried });

  // automations triggered on this lifecycle, then the ones the event triggers itself
  const candidates = [...(getTriggerIndex().get(cycle) ?? [])];
  for (const trigger of store.eventNow?.triggers ?? []) {
    if (trigger.cycle === cycle) {
      const skipOnResume = trigger.cycle === TimerLifeCycle.onStart && trigger.skipOnResume === true;
      candidates.push({ automationId: trigger.automationId, skipOnResume });
    }
  }

  // deduplicate — if the same automation appears multiple times on one lifecycle, fire it once
  const seen = new Set<string>();
  const automationIds = candidates
    .filter(({ skipOnResume }) => !(isResume && skipOnResume))
    .map(({ automationId }) => automationId)
    .filter((automationId) => {
      if (seen.has(automationId)) return false;
      seen.add(automationId);
      return true;
    });

  const shouldLog = !periodicCycles.has(cycle);
  for (const automationId of automationIds) {
    const automation = settings.automations[automationId];
    if (!automation) {
      continue;
    }

    const outputs = resolveOutputs(automation.action, settings.actions);
    const filter = resolveFilter(automation.filter, settings.filters);
    if (!outputs || !filter) {
      // the delete guards keep references whole, this covers a project file edited by hand
      if (shouldLog) {
        logger.warning(LogOrigin.Automation, 'Automation skipped', {
          reason: outputs ? 'missing-filter' : 'missing-action',
          title: automation.title,
          trigger: cycle,
        });
      }
      continue;
    }

    const availableOutputs = outputs.filter(isAvailable);
    if (availableOutputs.length === 0) {
      continue;
    }

    if (testConditions(filter.conditions, filter.rule, store)) {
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
