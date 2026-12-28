import type { Automation, AutomationSettings, DatabaseModel, Filter, NormalisedAutomation } from 'ontime-types';

import { getPartialProject } from '../../../models/dataModel.js';
import { is } from '../../../utils/is.js';
import type { ErrorEmitter } from '../../../utils/parserUtils.js';

/**
 * Parses the automation settings of a project file, which the migrations already brought to the current shape
 * The parts are checked for shape only, so a file never loses an automation over one bad output
 */
export function parseAutomationSettings(data: Partial<DatabaseModel>, emitError?: ErrorEmitter): AutomationSettings {
  const defaultAutomation: AutomationSettings = getPartialProject('automation');

  if (!data.automation) {
    emitError?.('No data found to import');
    return defaultAutomation;
  }
  return {
    enabledAutomations: data.automation.enabledAutomations ?? defaultAutomation.enabledAutomations,
    enabledOscIn: data.automation.enabledOscIn ?? defaultAutomation.enabledOscIn,
    oscPortIn: data.automation.oscPortIn ?? defaultAutomation.oscPortIn,
    automations: parseAutomations(data.automation.automations),
  };
}

function parseAutomations(maybeAutomations: unknown): NormalisedAutomation {
  if (!is.object(maybeAutomations)) return {};

  const automations: NormalisedAutomation = {};
  for (const [id, maybeAutomation] of Object.entries(maybeAutomations)) {
    if (!is.object(maybeAutomation)) continue;
    const automation = maybeAutomation as Partial<Automation>;
    automations[id] = {
      ...automation,
      id,
      title: is.string(automation.title) ? automation.title : '',
      triggers: is.array(automation.triggers) ? automation.triggers : [],
      filter: isFilter(automation.filter) ? automation.filter : { rule: 'all', conditions: [] },
      outputs: is.array(automation.outputs) ? automation.outputs : [],
    };
  }
  return automations;
}

function isFilter(value: unknown): value is Filter {
  return is.object(value) && is.objectWithKeys(value, ['rule', 'conditions']) && is.array(value.conditions);
}
