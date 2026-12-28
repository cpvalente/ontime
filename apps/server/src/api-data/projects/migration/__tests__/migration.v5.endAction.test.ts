import { type DatabaseModel, TimerLifeCycle } from 'ontime-types';

import { makeNewProject } from '../../../../models/dataModel.js';
import { parseDatabaseModel } from '../../projects.parser.js';
import { migrateLegacyProject } from '../db.migration.js';
import { migrateEndActions } from '../db.migration.v5.endAction.js';

const ownTrigger = { id: 't', cycle: TimerLifeCycle.onStart, automationId: 'own' };

/** a project with one event for each end action given, its id is the action */
function makeProject(endActions: string[], automation: object = {}) {
  const project = makeNewProject('main');
  const entries = Object.fromEntries(
    endActions.map((endAction) => [
      endAction,
      {
        id: endAction,
        type: 'event',
        cue: endAction,
        duration: 1000,
        timeEnd: 1000,
        endAction,
        triggers: [ownTrigger],
      },
    ]),
  );
  return {
    ...project,
    automation: { ...project.automation, automations: {}, ...automation },
    rundowns: { main: { ...project.rundowns.main, order: endActions, flatOrder: endActions, entries } },
  } as unknown as Partial<DatabaseModel>;
}

test('converting a project turns each end action into a trigger for the matching automation', () => {
  const converted = migrateLegacyProject(makeProject(['none', 'load-next', 'play-next'])).project;
  const { data, errors } = parseDatabaseModel(converted);
  expect(errors).toEqual([]);
  expect(Object.keys(data.automation.automations)).toEqual(['start-next', 'load-next']);

  const { entries } = data.rundowns.main;
  const finish = { id: expect.any(String), cycle: TimerLifeCycle.onFinish };
  expect(entries['none']).toMatchObject({ triggers: [ownTrigger] });
  expect(entries['load-next']).toMatchObject({ triggers: [ownTrigger, { ...finish, automationId: 'load-next' }] });
  expect(entries['play-next']).toMatchObject({ triggers: [ownTrigger, { ...finish, automationId: 'start-next' }] });
  for (const entry of Object.values(entries)) expect(entry).not.toHaveProperty('endAction');
});

test.each([
  { enabledAutomations: true, expected: 0 },
  { enabledAutomations: false, expected: 1 },
])('automations stay as the user set them: $enabledAutomations', ({ enabledAutomations, expected }) => {
  const { db, inactive } = migrateEndActions(makeProject(['none', 'play-next'], { enabledAutomations }));

  expect(db.automation?.enabledAutomations).toBe(enabledAutomations);
  expect(inactive).toBe(expected);
});
