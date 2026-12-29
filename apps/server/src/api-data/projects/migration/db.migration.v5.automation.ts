import { type DatabaseModel, type AutomationTrigger, type TimerLifeCycle, isTimerLifeCycle } from 'ontime-types';

import { is } from '../../../utils/is.js';

/**
 * Automation settings as saved before the triggers moved onto their automations
 * Kept here for the migrations which produce or read this shape
 */
export type LegacyAutomationSettings = {
  enabledAutomations: boolean;
  enabledOscIn: boolean;
  oscPortIn: number;
  triggers: LegacyTrigger[];
  automations: Record<string, LegacyAutomation>;
};

type LegacyTrigger = {
  id: string;
  title: string;
  trigger: TimerLifeCycle;
  automationId: string;
};

type LegacyAutomation = {
  id: string;
  title: string;
  filterRule: 'all' | 'any';
  filters: { field: string; operator: string; value: string }[];
  outputs: object[];
};

/**
 * Whether the automations still keep their triggers in a separate list
 * An empty list has nothing to move, the parser drops it
 * Runs after the v5 migration, which leaves the automation shape alone
 */
export function shouldMigrateAutomations(jsonData: Partial<DatabaseModel>): boolean {
  const automation: unknown = jsonData.automation;
  if (!is.object(automation)) return false;
  if (is.objectWithKeys(automation, ['triggers']) && is.array(automation.triggers) && automation.triggers.length > 0) {
    return true;
  }
  if (!is.objectWithKeys(automation, ['automations']) || !is.object(automation.automations)) return false;
  return Object.values(automation.automations).some((entry) => is.object(entry) && !('filter' in entry));
}

/**
 * Moves the triggers onto their automations
 * - each global trigger moves onto its automation, at most one per lifecycle
 * - the filter rule and filters of each automation become its filter
 * Trigger titles are dropped, and triggers of an automation which does not exist are dropped and counted
 * Event triggers are migrated separately, see migrateEventTriggers()
 */
export function migrateAutomations(jsonData: Partial<DatabaseModel>): {
  db: Partial<DatabaseModel>;
  droppedTriggers: number;
} {
  const legacy: unknown = jsonData.automation;
  if (!is.object(legacy)) return { db: jsonData, droppedTriggers: 0 };

  const { triggers: maybeTriggers, ...settings } = legacy as Partial<LegacyAutomationSettings>;
  const legacyAutomations: object = is.object(settings.automations) ? settings.automations : {};
  const triggers = is.array(maybeTriggers) ? maybeTriggers.filter(isLegacyTrigger) : [];

  const automations: Record<string, unknown> = {};
  for (const [id, entry] of Object.entries(legacyAutomations)) {
    if (!is.object(entry)) continue;
    // an automation already in the new shape is left as it is
    if ('filter' in entry) {
      automations[id] = entry;
      continue;
    }
    const { filterRule, filters, outputs, ...rest } = entry as Partial<LegacyAutomation>;
    automations[id] = {
      ...rest,
      id,
      triggers: toAutomationTriggers(triggers.filter((trigger) => trigger.automationId === id)),
      filter: { rule: filterRule === 'any' ? 'any' : 'all', conditions: is.array(filters) ? filters : [] },
      outputs: is.array(outputs) ? outputs : [],
    };
  }

  const droppedTriggers = triggers.filter((trigger) => !Object.hasOwn(automations, trigger.automationId)).length;
  const automation = { ...settings, automations } as DatabaseModel['automation'];

  return { db: { ...jsonData, automation }, droppedTriggers };
}

function isLegacyTrigger(value: unknown): value is LegacyTrigger {
  return (
    is.object(value) &&
    is.objectWithKeys(value, ['trigger', 'automationId']) &&
    is.string(value.trigger) &&
    isTimerLifeCycle(value.trigger) &&
    is.string(value.automationId)
  );
}

/**
 * Whether an event still keeps its lifecycle in `trigger`
 * Runs after the v5 migration, independent of the automation settings
 */
export function shouldMigrateEventTriggers(jsonData: Partial<DatabaseModel>): boolean {
  return eventTriggerLists(jsonData).some((triggers) => triggers.some(isLegacyTrigger));
}

/**
 * In an event trigger, `trigger` becomes `cycle` and the unused title is dropped
 * Triggers which do not have the legacy shape are left as they are
 */
export function migrateEventTriggers(jsonData: Partial<DatabaseModel>): Partial<DatabaseModel> {
  return mapEntries(jsonData, (entry) =>
    is.objectWithKeys(entry, ['triggers']) && is.array(entry.triggers)
      ? { ...entry, triggers: entry.triggers.map(toEventTrigger) }
      : entry,
  );
}

/** Changes the entries of every rundown, parts of the file which do not have the expected shape are left as they are */
export function mapEntries(
  jsonData: Partial<DatabaseModel>,
  transform: (entry: object) => object,
): Partial<DatabaseModel> {
  const rundowns: unknown = jsonData.rundowns;
  if (!is.object(rundowns)) return jsonData;

  const mapped = Object.fromEntries(
    Object.entries(rundowns).map(([rundownId, rundown]) => {
      if (!is.object(rundown) || !is.objectWithKeys(rundown, ['entries']) || !is.object(rundown.entries)) {
        return [rundownId, rundown];
      }
      const entries = Object.fromEntries(
        Object.entries(rundown.entries).map(([entryId, entry]) => [
          entryId,
          is.object(entry) ? transform(entry) : entry,
        ]),
      );
      return [rundownId, { ...rundown, entries }];
    }),
  );
  return { ...jsonData, rundowns: mapped as DatabaseModel['rundowns'] };
}

function eventTriggerLists(jsonData: Partial<DatabaseModel>): unknown[][] {
  const rundowns: unknown = jsonData.rundowns;
  if (!is.object(rundowns)) return [];
  return Object.values(rundowns).flatMap((rundown) => {
    if (!is.object(rundown) || !is.objectWithKeys(rundown, ['entries']) || !is.object(rundown.entries)) return [];
    return Object.values(rundown.entries).flatMap((entry) =>
      is.object(entry) && is.objectWithKeys(entry, ['triggers']) && is.array(entry.triggers) ? [entry.triggers] : [],
    );
  });
}

function toEventTrigger(trigger: unknown): unknown {
  if (!isLegacyTrigger(trigger) || !is.objectWithKeys(trigger, ['id']) || !is.string(trigger.id)) return trigger;
  const { id, automationId, trigger: cycle } = trigger;
  const migrated: AutomationTrigger = { id, automationId, cycle };
  return migrated;
}

/** repeated triggers of one lifecycle become one, as together they ran the automation once */
function toAutomationTriggers(triggers: LegacyTrigger[]): TimerLifeCycle[] {
  return [...new Set(triggers.map(({ trigger }) => trigger))];
}
