import {
  type AutomationFilter,
  type AutomationOutput,
  type FilterRule,
  LogOrigin,
  type RuntimeStore,
  TimerLifeCycle,
  isHTTPOutput,
  isOSCOutput,
  isOntimeAction,
} from 'ontime-types';
import { getPropertyFromPath } from 'ontime-utils';

import { isOntimeCloud } from '../../setup/environment.js';
import { eventStore } from '../../stores/EventStore.js';
import * as logger from '../logs/logs.service.js';
import { getAutomationTriggers, getAutomations, getAutomationsEnabled } from './automation.dao.js';
import {
  type AutomationState,
  isContained,
  isEquivalent,
  isGreaterThan,
  isLessThan,
  toAutomationState,
} from './automation.utils.js';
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
  if (!getAutomationsEnabled()) {
    return;
  }
  const store = toAutomationState({ ...eventStore.poll(), ...carried });

  let triggers = getAutomationTriggers();

  // get triggers from event
  if (store.eventNow?.triggers) {
    triggers = triggers.concat(store.eventNow.triggers);
  }

  // note: there are no onStop triggers in event
  const filteredTrigger = triggers.filter(
    (trigger) => trigger.trigger === cycle && !(isResume && trigger.skipOnResume),
  );
  if (filteredTrigger.length === 0) {
    return;
  }

  const automations = getAutomations();
  if (Object.keys(automations).length === 0) {
    return;
  }

  // deduplicate — if the same automation appears multiple times on one lifecycle, fire it once
  const seen = new Set<string>();
  const uniqueTriggers = filteredTrigger.filter((t) => {
    if (seen.has(t.automationId)) return false;
    seen.add(t.automationId);
    return true;
  });

  uniqueTriggers.forEach((trigger) => {
    const automation = automations[trigger.automationId];
    const outputs = automation?.outputs.filter(isAvailable) ?? [];
    if (outputs.length === 0) {
      return;
    }
    const shouldSend = testConditions(automation.filters, automation.filterRule, store);
    const shouldLog = !periodicCycles.has(cycle);
    if (shouldSend) {
      if (shouldLog) {
        logger.info(LogOrigin.Automation, 'Automation sent', { title: automation.title, trigger: cycle });
      }
      send(outputs, store);
    } else if (shouldLog) {
      logger.info(LogOrigin.Automation, 'Automation skipped', {
        reason: 'filters',
        title: automation.title,
        trigger: cycle,
      });
    }
  });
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
 * Checks whether the automation conditions are met
 */
export function testConditions(filters: AutomationFilter[], filterRule: FilterRule, store: object): boolean {
  if (filters.length === 0) {
    return true;
  }

  if (filterRule === 'all') {
    return filters.every(evaluateCondition);
  }

  return filters.some(evaluateCondition);

  function evaluateCondition(filter: AutomationFilter): boolean {
    const { field, operator, value } = filter;
    const lowerCasedValue = value.toLowerCase();
    const fieldValue = getPropertyFromPath(field, store);

    // if value is empty string, the user could be meaning to check if the value does not exist
    // we use loose equality to be able to check for converted values (eg '10' == 10)
    switch (operator) {
      case 'equals':
        return isEquivalent(fieldValue, lowerCasedValue);
      case 'not_equals':
        return !isEquivalent(fieldValue, lowerCasedValue);
      case 'greater_than':
        return isGreaterThan(fieldValue, value);
      case 'less_than':
        return isLessThan(fieldValue, value);
      case 'contains':
        return isContained(fieldValue, lowerCasedValue);
      case 'not_contains':
        return !isContained(fieldValue, lowerCasedValue);
      default: {
        operator satisfies never;
        return false;
      }
    }
  }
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
