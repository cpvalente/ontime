import { type AutomationTrigger, type DatabaseModel, TimerLifeCycle } from 'ontime-types';
import { generateId } from 'ontime-utils';

import {
  loadNextAutomationId,
  makeDefaultAutomations,
  startNextAutomationId,
} from '../../../models/defaultAutomations.js';
import { is } from '../../../utils/is.js';
import { mapEntries } from './db.migration.v5.automation.js';

/** what an event did when it finished, before its automations took over */
const automationOfEndAction = new Map<unknown, string>([
  ['play-next', startNextAutomationId],
  ['load-next', loadNextAutomationId],
]);

/**
 * Adds the automations of a new project, and turns the end action of each event into a trigger for one of them
 * End actions also ran with automations disabled, which stays the user's choice:
 * `inactive` counts the events which do not move on until automations are enabled
 * Runs last, once the automations have their current shape
 */
export function migrateEndActions(jsonData: Partial<DatabaseModel>): {
  db: Partial<DatabaseModel>;
  inactive: number;
} {
  let moved = 0;
  const db = mapEntries(jsonData, (entry) => {
    if (!('endAction' in entry)) return entry;
    const automationId = getAutomationId(entry);
    const { endAction: _endAction, ...event } = entry;
    if (automationId === undefined) return event;

    moved += 1;
    const trigger: AutomationTrigger = { id: generateId(), cycle: TimerLifeCycle.onFinish, automationId };
    const triggers = 'triggers' in event && is.array(event.triggers) ? event.triggers : [];
    return { ...event, triggers: [...triggers, trigger] };
  });

  const settings: unknown = db.automation;
  // without settings the parser uses those of a new project
  if (!is.object(settings)) return { db, inactive: 0 };

  const own = 'automations' in settings && is.object(settings.automations) ? settings.automations : {};
  const isDisabled = 'enabledAutomations' in settings && settings.enabledAutomations === false;
  const automation = {
    ...settings,
    automations: { ...makeDefaultAutomations(), ...own },
  } as DatabaseModel['automation'];

  return { db: { ...db, automation }, inactive: isDisabled ? moved : 0 };
}

function getAutomationId(entry: object): string | undefined {
  return 'endAction' in entry ? automationOfEndAction.get(entry.endAction) : undefined;
}
