import { TimerLifeCycle } from 'ontime-types';

import { makeNewProject } from '../../../../models/dataModel.js';
import { parseDatabaseModel } from '../../db.parser.js';
import { migrateAutomations, shouldMigrateAutomations } from '../db.migration.v5.automation.js';

const osc = { type: 'osc', targetIP: '127.0.0.1', targetPort: 53000, address: '/go', args: '' };

function makeLegacySettings() {
  return {
    enabledAutomations: true,
    enabledOscIn: false,
    oscPortIn: 8888,
    triggers: [
      { id: 't1', title: 'Show start', trigger: TimerLifeCycle.onStart, automationId: 'a1', skipOnResume: true },
      { id: 't2', title: 'Load', trigger: TimerLifeCycle.onLoad, automationId: 'a1' },
      { id: 't3', title: 'Repeated start', trigger: TimerLifeCycle.onStart, automationId: 'a1' },
      { id: 't4', title: 'Nothing to run', trigger: TimerLifeCycle.onStop, automationId: 'gone' },
    ],
    automations: {
      a1: {
        id: 'a1',
        title: 'QLab GO',
        filterRule: 'any',
        filters: [{ field: 'eventNow.cue', operator: 'not_equals', value: '' }],
        outputs: [osc],
        recipe: { id: 'qlab-go', values: { host: '127.0.0.1' } },
      },
      a2: { id: 'a2', title: 'Unused', filterRule: 'all', filters: [], outputs: [] },
    },
  };
}

describe('shouldMigrateAutomations()', () => {
  test.each([
    ['separate triggers', { automation: makeLegacySettings() }, true],
    ['an automation with filters and outputs', { automation: { automations: { a: { filters: [] } } } }, true],
    [
      'split automations',
      { automation: { automations: { a: { action: { type: 'local', outputs: [] } } }, filters: {}, actions: {} } },
      false,
    ],
    ['no automation settings', {}, false],
  ])('a file with %s should migrate: %s', (_, data, expected) => {
    expect(shouldMigrateAutomations(data as object)).toBe(expected);
  });
});

describe('migrateAutomations()', () => {
  test('moves each trigger onto its automation and keeps the filters and outputs as its own', () => {
    const { db, droppedTriggers } = migrateAutomations({ automation: makeLegacySettings() } as object);

    expect(db.automation).toStrictEqual({
      enabledAutomations: true,
      enabledOscIn: false,
      oscPortIn: 8888,
      automations: {
        a1: {
          id: 'a1',
          title: 'QLab GO',
          recipe: { id: 'qlab-go', values: { host: '127.0.0.1' } },
          // the repeated start trigger collapses into the first, which keeps skipOnResume
          triggers: [{ cycle: TimerLifeCycle.onStart, skipOnResume: true }, { cycle: TimerLifeCycle.onLoad }],
          filter: {
            type: 'local',
            filter: { rule: 'any', conditions: [{ field: 'eventNow.cue', operator: 'not_equals', value: '' }] },
          },
          action: { type: 'local', outputs: [osc] },
        },
        a2: {
          id: 'a2',
          title: 'Unused',
          triggers: [],
          filter: { type: 'local', filter: { rule: 'all', conditions: [] } },
          action: { type: 'local', outputs: [] },
        },
      },
      filters: {},
      actions: {},
    });
    expect(droppedTriggers).toBe(1);
  });

  test('does not change the source data', () => {
    const data = { automation: makeLegacySettings() };
    const copy = structuredClone(data);

    migrateAutomations(data as object);

    expect(data).toStrictEqual(copy);
  });

  test('event triggers are left as they are', () => {
    const eventTrigger = { id: 'e1', title: 'Event', trigger: TimerLifeCycle.onFinish, automationId: 'a1' };
    const rundowns = { default: { entries: { e: { id: 'e', type: 'event', triggers: [eventTrigger] } } } };

    const { db } = migrateAutomations({ automation: makeLegacySettings(), rundowns } as object);

    expect(db.rundowns).toBe(rundowns);
  });
});

test('a project with separate triggers loads with the triggers on its automations', () => {
  const { data, migrated } = parseDatabaseModel({ ...makeNewProject(), automation: makeLegacySettings() } as object);

  expect(migrated).toBe(true);
  expect(data.automation).not.toHaveProperty('triggers');
  expect(data.automation.automations.a1?.triggers).toHaveLength(2);
});
