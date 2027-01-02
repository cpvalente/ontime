import { TimerLifeCycle } from 'ontime-types';

import { makeNewProject } from '../../../../models/dataModel.js';
import { parseDatabaseModel } from '../../projects.parser.js';
import { isLegacyProject, migrateLegacyProject } from '../db.migration.js';
import { migrateAutomations, shouldMigrateAutomations } from '../db.migration.v5.automation.js';

const osc = { type: 'osc', targetIP: '127.0.0.1', targetPort: 53000, address: '/go', args: '' };

function makeLegacySettings() {
  return {
    enabledAutomations: true,
    enabledOscIn: false,
    oscPortIn: 8888,
    triggers: [
      { id: 't1', title: 'Show start', trigger: TimerLifeCycle.onStart, automationId: 'a1' },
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
      'automations with their triggers',
      { automation: { automations: { a: { filter: { rule: 'all', conditions: [] }, outputs: [] } } } },
      false,
    ],
    ['an empty list of triggers', { automation: { triggers: [], automations: {} } }, false],
    ['no automation settings', {}, false],
  ])('a file with %s should migrate: %s', (_, data, expected) => {
    expect(shouldMigrateAutomations(data as object)).toBe(expected);
  });
});

describe('migrateAutomations()', () => {
  test('moves each trigger onto its automation and turns its filter rule and filters into its filter', () => {
    const { db, droppedTriggers } = migrateAutomations({ automation: makeLegacySettings() } as object);

    expect(db.automation).toStrictEqual({
      enabledAutomations: true,
      enabledOscIn: false,
      oscPortIn: 8888,
      automations: {
        a1: {
          id: 'a1',
          title: 'QLab GO',
          // the repeated start trigger collapses into the first
          triggers: [TimerLifeCycle.onStart, TimerLifeCycle.onLoad],
          filter: { rule: 'any', conditions: [{ field: 'eventNow.cue', operator: 'not_equals', value: '' }] },
          outputs: [osc],
        },
        a2: {
          id: 'a2',
          title: 'Unused',
          triggers: [],
          filter: { rule: 'all', conditions: [] },
          outputs: [],
        },
      },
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

test('a project with separate triggers is converted with the triggers on its automations', () => {
  const project = { ...makeNewProject(), automation: makeLegacySettings() } as object;
  expect(isLegacyProject(project)).toBe(true);

  const converted = migrateLegacyProject(project).project;
  expect(isLegacyProject(converted)).toBe(false);

  const { data } = parseDatabaseModel(converted);
  expect(data.automation).not.toHaveProperty('triggers');
  expect(data.automation.automations.a1?.triggers).toHaveLength(2);
});
