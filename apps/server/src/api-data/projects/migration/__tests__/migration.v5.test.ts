import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { DatabaseModel } from 'ontime-types';

import { stringifyProjectFile } from '../../../../classes/data-provider/DataProvider.utils.js';
import { ONTIME_VERSION } from '../../../../ONTIME_VERSION.js';
import { parseDatabaseModel } from '../../projects.parser.js';
import { isLegacyProject, migrateLegacyProject } from '../db.migration.js';
import type { LegacyAutomationSettings } from '../db.migration.v5.automation.js';
import * as v5 from '../db.migration.v5.js';

const fixturesDir = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');

function readFixture(fileName: string) {
  return JSON.parse(readFileSync(join(fixturesDir, fileName), 'utf-8'));
}

/** the v4 record as a v5 list, each field holding its key */
function asList(record: object) {
  return Object.entries(record).map(([key, field]) => ({ ...field, key }));
}

describe('shouldMigrateToV5()', () => {
  test.each([
    ['a custom fields record', { customFields: {} }, true],
    ['a custom fields list', { customFields: [] }, false],
    ['no custom fields', {}, false],
  ])('a file with %s should migrate: %s', (_, data, expected) => {
    expect(v5.shouldMigrateToV5(data as object)).toBe(expected);
  });
});

describe('migrateToV5()', () => {
  test('turns the custom fields record into a list, keeping its key order', () => {
    const data = readFixture('v4.15.json');
    const migrated = v5.migrateToV5(data);
    expect(migrated.customFields).toStrictEqual(asList(data.customFields));
    // the fixture events share their warning and danger times, which move to the project
    expect(migrated.settings?.phaseThresholds).toStrictEqual({
      warning: { unit: 'time', value: 500000 },
      danger: { unit: 'time', value: 100000 },
    });
    expect({
      ...migrated,
      customFields: data.customFields,
      settings: data.settings,
      rundowns: data.rundowns,
    }).toStrictEqual(data);
  });

  test('events at the 4.x default warning and danger times inherit the project thresholds', () => {
    const event = (id: string, timeWarning: number, timeDanger: number) => ({
      id,
      type: 'event',
      timeWarning,
      timeDanger,
    });
    const data = {
      customFields: {},
      rundowns: {
        default: {
          entries: {
            defaults: event('defaults', 120000, 60000),
            custom: event('custom', 300000, 120000),
            group: { id: 'group', type: 'group' },
          },
        },
      },
    } as unknown as Parameters<typeof v5.migrateToV5>[0];

    const { entries } = v5.migrateToV5(data).rundowns!.default;
    expect(entries.defaults).toMatchObject({ timeWarning: null, timeDanger: null });
    expect(entries.custom).toMatchObject({ timeWarning: 300000, timeDanger: 120000 });
    expect(entries.group).toStrictEqual({ id: 'group', type: 'group' });
  });

  test('a time every event shares becomes the project threshold, which the events inherit', () => {
    const event = (id: string, timeWarning: number, timeDanger: number) => ({
      id,
      type: 'event',
      timeWarning,
      timeDanger,
    });
    const data = {
      customFields: {},
      settings: { version: '4.15.0' },
      rundowns: {
        first: { entries: { a: event('a', 300000, 60000), b: event('b', 300000, 90000) } },
        second: { entries: { c: event('c', 300000, 30000) } },
      },
    } as unknown as Parameters<typeof v5.migrateToV5>[0];

    const migrated = v5.migrateToV5(data);
    expect(migrated.settings?.phaseThresholds).toStrictEqual({
      warning: { unit: 'time', value: 300000 },
      danger: { unit: 'time', value: 60000 },
    });
    expect(migrated.rundowns!.first.entries).toMatchObject({
      a: { timeWarning: null, timeDanger: null },
      b: { timeWarning: null, timeDanger: 90000 },
    });
    expect(migrated.rundowns!.second.entries.c).toMatchObject({ timeWarning: null, timeDanger: 30000 });
  });

  test('keeps the 4.x default times in the project, not the v5 percentages', () => {
    const data = {
      customFields: {},
      settings: { version: '4.15.0' },
      rundowns: { default: { entries: { a: { id: 'a', type: 'event', timeWarning: 120000, timeDanger: 60000 } } } },
    } as unknown as Parameters<typeof v5.migrateToV5>[0];

    const migrated = v5.migrateToV5(data);
    expect(migrated.settings).toStrictEqual({
      version: '4.15.0',
      phaseThresholds: { warning: { unit: 'time', value: 120000 }, danger: { unit: 'time', value: 60000 } },
    });
    expect(migrated.rundowns!.default.entries.a).toMatchObject({ timeWarning: null, timeDanger: null });
  });
  test('automations read offset.current instead of the absolute and relative offset', () => {
    const automation: LegacyAutomationSettings = {
      enabledAutomations: true,
      enabledOscIn: false,
      oscPortIn: 8888,
      triggers: [],
      automations: {
        one: {
          id: 'one',
          title: 'one',
          filterRule: 'all',
          filters: [{ field: 'offset.absolute', operator: 'greater_than', value: '0' }],
          outputs: [
            {
              type: 'http',
              url: 'http://localhost/?a={{offset.absolute}}&b={{offset.relative}}&c={{offset.expectedRundownEnd}}',
            },
          ],
        },
      },
    };

    const migrated = v5.migrateToV5({ automation } as unknown as Partial<DatabaseModel>);
    const { automations } = migrated.automation as unknown as LegacyAutomationSettings;

    expect(automations.one.filters).toStrictEqual([{ field: 'offset.current', operator: 'greater_than', value: '0' }]);
    expect(automations.one.outputs).toStrictEqual([
      {
        type: 'http',
        url: 'http://localhost/?a={{offset.current}}&b={{offset.current}}&c={{offset.expectedRundownEnd}}',
      },
    ]);
  });
});

describe('v4 project files load in v5', () => {
  test('a v4 file loads and is stamped with v5', () => {
    const { data, errors } = parseDatabaseModel(migrateLegacyProject(readFixture('v4.15.json')).project);

    expect(errors).toStrictEqual([]);
    expect(data.settings.version).toBe(ONTIME_VERSION);
    expect(Object.keys(data.rundowns)).toHaveLength(1);
    const rundown = Object.values(data.rundowns)[0];
    expect(rundown.order.length).toBeGreaterThan(0);
    expect(Object.keys(rundown.entries).length).toBeGreaterThan(0);
  });

  test('a v4 file keeps its project, entries and custom fields', () => {
    const fixture = readFixture('v4.15.json');
    const { data } = parseDatabaseModel(migrateLegacyProject(fixture).project);

    expect(data.project).toMatchObject(fixture.project);
    expect(data.customFields).toStrictEqual(asList(fixture.customFields));
    expect(Object.keys(data.rundowns.demo.entries).sort()).toStrictEqual(
      Object.keys(fixture.rundowns.demo.entries).sort(),
    );
    for (const [id, entry] of Object.entries(fixture.rundowns.demo.entries)) {
      if ((entry as { custom?: object }).custom) {
        expect(data.rundowns.demo.entries[id]).toMatchObject({ custom: (entry as { custom: object }).custom });
      }
    }
  });

  test('a v4 file is converted once, and what v5 saves is not a legacy project', () => {
    const fixture = readFixture('v4.15.json');
    expect(isLegacyProject(fixture)).toBe(true);

    const converted = migrateLegacyProject(fixture).project;
    expect(isLegacyProject(converted)).toBe(false);
    const { data } = parseDatabaseModel(converted);
    const saved = JSON.parse(stringifyProjectFile(data));
    expect(isLegacyProject(saved)).toBe(false);
    expect(parseDatabaseModel(saved)).toEqual({ data, errors: [] });
  });

  test('a project from before v3 cannot be converted', () => {
    const v2 = { settings: { app: 'ontime', version: '2.28.0' } } as unknown as Partial<DatabaseModel>;

    expect(isLegacyProject(v2)).toBe(true);
    expect(() => migrateLegacyProject(v2)).toThrow();
  });
});
