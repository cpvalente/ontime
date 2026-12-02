import type {
  ActionSource,
  Automation,
  AutomationSettings,
  DatabaseModel,
  FilterSource,
  NormalisedActions,
  NormalisedAutomation,
  NormalisedFilters,
} from 'ontime-types';

import { getPartialProject } from '../../models/dataModel.js';
import { is } from '../../utils/is.js';
import type { ErrorEmitter } from '../../utils/parserUtils.js';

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
    filters: parseRecord<NormalisedFilters>(data.automation.filters),
    actions: parseRecord<NormalisedActions>(data.automation.actions),
  };
}

function parseRecord<T extends object>(maybeRecord: unknown): T {
  if (!is.object(maybeRecord)) return {} as T;
  return maybeRecord as T;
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
      filter: isFilterSource(automation.filter) ? automation.filter : emptyFilter(),
      action: isActionSource(automation.action) ? automation.action : emptyAction(),
    };
  }
  return automations;
}

function isFilterSource(value: unknown): value is FilterSource {
  if (!is.object(value)) return false;
  if (is.objectWithKeys(value, ['type', 'filter']) && value.type === 'local') return is.object(value.filter);
  if (is.objectWithKeys(value, ['type', 'filterId']) && value.type === 'shared') return is.string(value.filterId);
  return false;
}

function isActionSource(value: unknown): value is ActionSource {
  if (!is.object(value)) return false;
  if (is.objectWithKeys(value, ['type', 'outputs']) && value.type === 'local') return is.array(value.outputs);
  if (is.objectWithKeys(value, ['type', 'actionId']) && value.type === 'shared') return is.string(value.actionId);
  return false;
}

function emptyFilter(): FilterSource {
  return { type: 'local', filter: { rule: 'all', conditions: [] } };
}

function emptyAction(): ActionSource {
  return { type: 'local', outputs: [] };
}
