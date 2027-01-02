import type { Automation, Filter, NormalisedAutomation } from 'ontime-types';

/** Fixed ids, so the migration can point events at these automations */
export const startNextAutomationId = 'start-next';
export const loadNextAutomationId = 'load-next';

/** Roll moves on by itself, a second step would skip an event */
const notInRoll: Filter = {
  rule: 'all',
  conditions: [{ field: 'timer.playback', operator: 'not_equals', value: 'roll' }],
};

const startNext: Automation = {
  id: startNextAutomationId,
  title: 'Start next event',
  triggers: [],
  filter: notInRoll,
  outputs: [{ type: 'ontime', action: 'playback-next' }],
};

const loadNext: Automation = {
  id: loadNextAutomationId,
  title: 'Load next event',
  triggers: [],
  filter: notInRoll,
  outputs: [{ type: 'ontime', action: 'playback-load-next' }],
};

/** The automations every new project has, they only run from the events which use them */
export function makeDefaultAutomations(): NormalisedAutomation {
  return structuredClone({ [startNextAutomationId]: startNext, [loadNextAutomationId]: loadNext });
}
