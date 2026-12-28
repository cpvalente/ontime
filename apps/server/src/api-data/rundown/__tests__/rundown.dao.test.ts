import {
  type Day,
  CustomFields,
  OntimeDelay,
  OntimeEntry,
  OntimeEvent,
  OntimeGroup,
  OntimeMilestone,
  SupportedEntry,
  TimeStrategy,
} from 'ontime-types';
import { MILLIS_PER_HOUR, MILLIS_PER_MINUTE, dayInMs } from 'ontime-utils';

import { stringifyProjectFile } from '../../../classes/data-provider/DataProvider.utils.js';
import { demoDb } from '../../../models/demoProject.js';
import { parseDatabaseModel } from '../../projects/projects.parser.js';
import {
  makeCustomField,
  makeOntimeDelay,
  makeOntimeEvent,
  makeOntimeGroup,
  makeOntimeMilestone,
  makeRundown,
} from '../__mocks__/rundown.mocks.js';
import {
  createTransaction,
  customFieldMutation,
  getProcessedRundown,
  getProjectCustomFields,
  previewEdits,
  processRundown,
  rundownCache,
  rundownMutation,
} from '../rundown.dao.js';
import { type ProcessedRundownMetadata } from '../rundown.parser.js';

const setRundownMock = vi.fn();
const setCustomFieldsMock = vi.fn();
const getRundownMock = vi.fn();

vi.mock('../../../classes/data-provider/DataProvider.js', () => {
  return {
    getDataProvider: vi.fn().mockImplementation(() => {
      return {
        setRundown: setRundownMock,
        setCustomFields: setCustomFieldsMock,
        getRundown: getRundownMock,
        getProjectRundowns: () => ({ background: {} }),
        getCustomFields: () => [],
      };
    }),
  };
});

afterAll(() => {
  vi.clearAllMocks();
});

describe('createTransaction', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it('should return a snapshot of the cached data and an commit function', () => {
    const { rundown, customFields, commit } = createTransaction({ mutableRundown: true, mutableCustomFields: true });
    expect(rundown).toBeDefined();
    expect(customFields).toBeDefined();
    expect(typeof commit).toBe('function');
  });

  it('should return the updated data after commit is called and writes are scheduled', async () => {
    const { rundown, customFields, commit } = createTransaction({ mutableRundown: true, mutableCustomFields: true });
    rundown.title = 'Another Title';
    customFields.push({ key: 'newField', label: 'New Field', type: 'text', colour: 'blue' });

    const updated = await commit();

    expect(updated.rundown.title).toBe('Another Title');
    expect(updated.customFields).toEqual([expect.objectContaining({ key: 'newField' })]);

    expect(setRundownMock).toHaveBeenCalledOnce();
    expect(setCustomFieldsMock).toHaveBeenCalledExactlyOnceWith(updated.customFields);
  });
});

describe('previewEdits()', () => {
  it('processes the edits as a save would, and leaves the loaded rundown as it was', () => {
    rundownCache.init(
      makeRundown({
        order: ['group'],
        entries: {
          group: makeOntimeGroup({ id: 'group', entries: ['1', '2'] }),
          '1': makeOntimeEvent({ id: '1', timeStart: 0, timeEnd: 10, duration: 10, custom: {}, triggers: [] }),
          '2': makeOntimeEvent({
            id: '2',
            timeStart: 10,
            timeEnd: 20,
            duration: 10,
            linkStart: true,
            timeStrategy: TimeStrategy.LockDuration,
            custom: {},
            triggers: [],
          }),
        },
      }),
      [],
    );
    const { rundown, metadata } = rundownCache.get();
    const before = structuredClone({ rundown, metadata });
    setRundownMock.mockClear();

    const preview = previewEdits([{ id: '1', duration: 30 }]);

    expect(preview.rundown.entries['2']).toMatchObject({ timeStart: 30, timeEnd: 40 });
    expect(preview.rundown.entries.group).toMatchObject({ timeEnd: 40 });
    expect(preview.metadata.totalDuration).toBe(40);
    expect(rundownCache.get().metadata).toBe(metadata);
    expect({ rundown, metadata }).toStrictEqual(before);
    expect(setRundownMock).not.toHaveBeenCalled();
  });
});

describe('project file', () => {
  it('derives the same rundown from the file it saves', () => {
    rundownCache.init(demoDb.rundowns.default, demoDb.customFields);
    const loaded = structuredClone(rundownCache.get().rundown);

    const file = stringifyProjectFile({ ...demoDb, rundowns: { [loaded.id]: loaded } });
    const { data } = parseDatabaseModel(JSON.parse(file));
    rundownCache.init(data.rundowns[loaded.id], data.customFields);

    expect(rundownCache.get().rundown).toStrictEqual(loaded);
  });
});

describe('rundownCache.init()', () => {
  it('keeps the custom fields in their given order, without holding on to the source', () => {
    const customFields: CustomFields = [makeCustomField({ label: 'First' }), makeCustomField({ label: '2' })];
    rundownCache.init(makeRundown({}), customFields);

    expect(getProjectCustomFields().map((field) => field.key)).toEqual(['First', '2']);
    expect(getProjectCustomFields()).not.toBe(customFields);
  });
});

describe('getProcessedRundown()', () => {
  it('serves the loaded rundown from cache', () => {
    rundownCache.init(makeRundown({ id: 'loaded' }), []);

    expect(getProcessedRundown('loaded')).toBe(rundownCache.get().rundown);
    expect(getRundownMock).not.toHaveBeenCalled();
  });

  it('reads and processes a rundown which is not loaded', () => {
    rundownCache.init(makeRundown({ id: 'loaded' }), []);
    getRundownMock.mockReturnValueOnce(
      makeRundown({
        id: 'background',
        entries: { a: makeOntimeEvent({ id: 'a' }) },
        order: ['a'],
        flatOrder: [],
      }),
    );

    const result = getProcessedRundown('background');

    expect(getRundownMock).toHaveBeenCalledWith('background');
    expect(result.id).toBe('background');
    // processing derives the flat order from the stored order
    expect(result.flatOrder).toEqual(['a']);
  });
});

describe('processRundown()', () => {
  test('benchmark function execution time', () => {
    const t1 = performance.now();
    let result: ProcessedRundownMetadata | null = null;
    for (let i = 0; i < 100; i++) {
      result = processRundown(demoDb.rundowns.default, demoDb.customFields);
    }
    const t2 = performance.now();
    console.warn(
      'Rundown generation took',
      t2 - t1,
      'milliseconds for 100x',
      Object.keys(result?.entries ?? {}).length,
      'events',
    );
    expect(t2 - t1).lessThan(120);
  });

  it('generates metadata from given rundown', () => {
    const initResult = processRundown(demoDb.rundowns.default, demoDb.customFields);

    expect(initResult.order.length).toBe(4);
    expect(initResult.flatEntryOrder.length).toBe(14);
    expect(initResult.timedEventOrder.length).toBe(6);
    expect(initResult.playableEventOrder.length).toBe(6);
    expect(initResult.firstStart).toBe(MILLIS_PER_HOUR * 10);
    expect(initResult.lastEnd).toBe(MILLIS_PER_HOUR * 14);
    expect(initResult.totalDays).toBe(0);
    expect(initResult.totalDelay).toBe(0);
  });

  it('creates normalised versions of a given rundown', () => {
    const rundown = makeRundown({
      order: ['1', '2', '3'],
      entries: {
        '1': makeOntimeEvent({ id: '1' }),
        '2': makeOntimeGroup({ id: '2' }),
        '3': makeOntimeDelay({ id: '3' }),
      },
    });

    const initResult = processRundown(rundown, []);
    expect(initResult.order.length).toBe(3);
    expect(initResult.order).toStrictEqual(['1', '2', '3']);
    expect(initResult.entries['1'].type).toBe(SupportedEntry.Event);
    expect(initResult.entries['2'].type).toBe(SupportedEntry.Group);
    expect(initResult.entries['3'].type).toBe(SupportedEntry.Delay);
  });

  it('produces order, flatOrder and applies delays to following events', () => {
    const rundown = makeRundown({
      order: ['1', 'delay', '2'],
      entries: {
        '1': makeOntimeEvent({ id: '1', timeStart: 0, timeEnd: 1000, duration: 1000 }),
        delay: makeOntimeDelay({ id: 'delay', duration: 250 }),
        '2': makeOntimeEvent({ id: '2', timeStart: 1000, timeEnd: 2000, duration: 1000 }),
      },
    });

    const processed = processRundown(rundown, []);

    expect(processed.order).toEqual(['1', 'delay', '2']);
    expect(processed.flatEntryOrder).toEqual(['1', 'delay', '2']);
    expect((processed.entries['2'] as OntimeEvent).delay).toBe(250);
  });

  it('calculates delays versions of a given rundown', () => {
    const rundown = makeRundown({
      order: ['1', '2'],
      entries: {
        '1': makeOntimeDelay({ id: '1', duration: 100 }),
        '2': makeOntimeEvent({ id: '2', timeStart: 1, timeEnd: 100 }),
      },
    });

    const initResult = processRundown(rundown, []);
    expect(initResult.order.length).toBe(2);
    expect((initResult.entries['2'] as OntimeEvent).delay).toBe(100);
    expect(initResult.totalDelay).toBe(100);
  });

  it('accounts for gaps in rundown when calculating delays', () => {
    const rundown = makeRundown({
      order: ['1', 'delay', '2', 'group', '3', 'another-group', '4'],
      entries: {
        '1': makeOntimeEvent({ id: '1', timeStart: 100, timeEnd: 200, duration: 100 }),
        delay: makeOntimeDelay({ id: 'delay', duration: 200 }),
        '2': makeOntimeEvent({ id: '2', timeStart: 200, timeEnd: 300, duration: 100 }),
        group: makeOntimeGroup({ id: 'group', title: 'break' }),
        '3': makeOntimeEvent({ id: '3', timeStart: 400, timeEnd: 500, duration: 100 }),
        'another-group': makeOntimeGroup({ id: 'another-group', title: 'another-break' }),
        '4': makeOntimeEvent({ id: '4', timeStart: 600, timeEnd: 700, duration: 100 }),
      },
    });

    const initResult = processRundown(rundown, []);
    expect(initResult.order.length).toBe(7);
    expect((initResult.entries['1'] as OntimeEvent).delay).toBe(0);
    expect((initResult.entries['2'] as OntimeEvent).delay).toBe(200);
    expect((initResult.entries['3'] as OntimeEvent).delay).toBe(100);
    expect((initResult.entries['4'] as OntimeEvent).delay).toBe(0);
    expect(initResult.totalDelay).toBe(0);
    expect(initResult.totalDuration).toBe(700 - 100);
  });

  it('accounts for overlaps in rundown', () => {
    const rundown = makeRundown({
      order: ['1', '2', '3'],
      entries: {
        '1': makeOntimeEvent({ id: '1', timeStart: 9000, timeEnd: 10000, duration: 1000 }),
        '2': makeOntimeEvent({ id: '2', timeStart: 9250, timeEnd: 9500, duration: 250 }),
        '3': makeOntimeEvent({ id: '3', timeStart: 9500, timeEnd: 10500, duration: 1000 }),
      },
    });

    const initResult = processRundown(rundown, []);
    expect(initResult.totalDuration).toBe(10500 - 9000); // last end - first start
  });

  it('accounts for overlaps in rundown (with added gap)', () => {
    const rundown = makeRundown({
      order: ['1', '2', '3', '4'],
      entries: {
        '1': makeOntimeEvent({ id: '1', timeStart: 9000, timeEnd: 10000, duration: 1000 }),
        '2': makeOntimeEvent({ id: '2', timeStart: 9250, timeEnd: 9500, duration: 250 }),
        '3': makeOntimeEvent({ id: '3', timeStart: 9500, timeEnd: 10500, duration: 1000 }),
        '4': makeOntimeEvent({ id: '4', timeStart: 15000, timeEnd: 20000, duration: 5000 }),
      },
    });

    const initResult = processRundown(rundown, []);
    expect(initResult.totalDuration).toBe(20000 - 9000); // last end - first start
  });

  it('accounts for overlaps in rundown (with multiple days)', () => {
    const rundown = makeRundown({
      order: ['1', '2', '3', '4'],
      entries: {
        '1': makeOntimeEvent({
          id: '1',
          timeStart: 9 * MILLIS_PER_HOUR,
          timeEnd: 10 * MILLIS_PER_HOUR,
          duration: MILLIS_PER_HOUR,
        }),
        '2': makeOntimeEvent({
          id: '2',
          timeStart: 9 * MILLIS_PER_HOUR + 15 * MILLIS_PER_MINUTE,
          timeEnd: 9 * MILLIS_PER_HOUR + 45 * MILLIS_PER_MINUTE,
          duration: 30 * MILLIS_PER_MINUTE,
        }),
        '3': makeOntimeEvent({
          id: '3',
          timeStart: 9 * MILLIS_PER_HOUR + 30 * MILLIS_PER_MINUTE,
          timeEnd: 10 * MILLIS_PER_HOUR + 30 * MILLIS_PER_MINUTE,
          duration: MILLIS_PER_HOUR,
        }),
        '4': makeOntimeEvent({
          id: '4',
          timeStart: 9 * MILLIS_PER_HOUR,
          timeEnd: 10 * MILLIS_PER_HOUR,
          duration: MILLIS_PER_HOUR,
        }),
      },
    });

    const initResult = processRundown(rundown, []);
    expect(initResult.totalDuration).toBe(dayInMs + MILLIS_PER_HOUR); // day + last end - first start
  });

  it('a gap absorbs a delay between it and its event', () => {
    const rundown = makeRundown({
      order: ['1', 'delay', '2'],
      entries: {
        '1': makeOntimeEvent({ id: '1', timeStart: 0, timeEnd: 100, duration: 100 }),
        delay: makeOntimeDelay({ id: 'delay', duration: 500 }),
        '2': makeOntimeEvent({ id: '2', timeStart: 500, timeEnd: 600, duration: 100 }),
      },
    });

    const initResult = processRundown(rundown, []);
    expect(initResult.entries['2']).toMatchObject({
      gap: 400,
      delay: 100,
    });
    expect(initResult.totalDelay).toBe(100);
    expect(initResult.totalDuration).toBe(600);
  });

  it('a count to end event absorbs a delay, as its end is a deadline', () => {
    const rundown = makeRundown({
      order: ['delay', '1', '2'],
      entries: {
        delay: makeOntimeDelay({ id: 'delay', duration: 30 }),
        '1': makeOntimeEvent({ id: '1', timeStart: 0, timeEnd: 100, duration: 100, countToEnd: true }),
        '2': makeOntimeEvent({ id: '2', timeStart: 100, timeEnd: 200, duration: 100, linkStart: true }),
      },
    });

    const initResult = processRundown(rundown, []);
    expect(initResult.entries['1']).toMatchObject({ delay: 30 });
    expect(initResult.entries['2']).toMatchObject({ delay: 0 });
  });

  it('a count to end event passes on only the delay longer than itself', () => {
    const rundown = makeRundown({
      order: ['delay', '1', '2'],
      entries: {
        delay: makeOntimeDelay({ id: 'delay', duration: 130 }),
        '1': makeOntimeEvent({ id: '1', timeStart: 0, timeEnd: 100, duration: 100, countToEnd: true }),
        '2': makeOntimeEvent({ id: '2', timeStart: 100, timeEnd: 200, duration: 100, linkStart: true }),
      },
    });

    const initResult = processRundown(rundown, []);
    expect(initResult.entries['2']).toMatchObject({ delay: 30 });
  });

  it('a gap absorbs the sum of the delays before it', () => {
    const rundown = makeRundown({
      order: ['delay1', '1', 'delay2', '2'],
      entries: {
        delay1: makeOntimeDelay({ id: 'delay', duration: 100 }),
        '1': makeOntimeEvent({ id: '1', timeStart: 0, timeEnd: 100, duration: 100 }),
        delay2: makeOntimeDelay({ id: 'delay', duration: 300 }),
        '2': makeOntimeEvent({ id: '2', timeStart: 300, timeEnd: 400, duration: 100 }),
      },
    });

    const initResult = processRundown(rundown, []);
    expect(initResult.entries['1']).toMatchObject({
      gap: 0,
      delay: 100,
    });
    expect(initResult.entries['2']).toMatchObject({
      gap: 200,
      delay: 200, // 100 + 300, less the gap
    });
    expect(initResult.totalDelay).toBe(200);
    expect(initResult.totalDuration).toBe(400);
  });

  it('handles negative delays on gaps', () => {
    const rundown = makeRundown({
      order: ['delay1', '1', 'delay2', '2'],
      entries: {
        delay1: makeOntimeDelay({ id: 'delay', duration: -100 }),
        '1': makeOntimeEvent({ id: '1', timeStart: 0, timeEnd: 100, duration: 100 }),
        delay2: makeOntimeDelay({ id: 'delay', duration: -300 }),
        '2': makeOntimeEvent({ id: '2', timeStart: 300, timeEnd: 400, duration: 100 }),
      },
    });

    const initResult = processRundown(rundown, []);
    expect(initResult.entries['1']).toMatchObject({
      gap: 0,
      delay: -100,
    });
    expect(initResult.entries['2']).toMatchObject({
      gap: 200,
      delay: -400,
    });
    expect(initResult.totalDelay).toBe(-400);
    expect(initResult.totalDuration).toBe(400);
  });

  it('handles negative delays', () => {
    const rundown = makeRundown({
      order: ['1', 'delay', '2', 'group', '3', 'another-group', '4'],
      entries: {
        '1': makeOntimeEvent({ id: '1', timeStart: 100, timeEnd: 200, duration: 100 }),
        delay: makeOntimeDelay({ id: 'delay', duration: -200 }),
        '2': makeOntimeEvent({ id: '2', timeStart: 200, timeEnd: 300, duration: 100 }),
        group: makeOntimeGroup({ id: 'group', title: 'break' }),
        '3': makeOntimeEvent({ id: '3', timeStart: 400, timeEnd: 500, duration: 100 }),
        'another-group': makeOntimeGroup({ id: 'another-group', title: 'another-break' }),
        '4': makeOntimeEvent({ id: '4', timeStart: 600, timeEnd: 700, duration: 100 }),
      },
    });

    const initResult = processRundown(rundown, []);
    expect(initResult.order.length).toBe(7);
    expect((initResult.entries['1'] as OntimeEvent).delay).toBe(0);
    expect((initResult.entries['2'] as OntimeEvent).delay).toBe(-200);
    expect((initResult.entries['3'] as OntimeEvent).delay).toBe(-200);
    expect((initResult.entries['4'] as OntimeEvent).delay).toBe(-200);
    expect(initResult.totalDelay).toBe(-200);
    expect(initResult.totalDuration).toBe(700 - 100);
  });

  it('links times across events', () => {
    const rundown = makeRundown({
      order: ['1', '2', 'group', 'delay', '3'],
      entries: {
        '1': makeOntimeEvent({
          id: '1',
          timeStart: 1,
          duration: 1,
          timeEnd: 2,
          timeStrategy: TimeStrategy.LockEnd,
        }),
        '2': makeOntimeEvent({
          id: '2',
          timeStart: 11,
          duration: 1,
          timeEnd: 12,
          linkStart: true,
          timeStrategy: TimeStrategy.LockEnd,
        }),
        group: makeOntimeGroup({ id: 'group' }),
        delay: makeOntimeDelay({ id: 'delay' }),
        '3': makeOntimeEvent({
          id: '3',
          timeStart: 21,
          duration: 1,
          timeEnd: 22,
          linkStart: true,
          timeStrategy: TimeStrategy.LockEnd,
        }),
      },
    });

    const initResult = processRundown(rundown, []);
    expect(initResult.order.length).toBe(5);
    expect((initResult.entries['2'] as OntimeEvent).timeStart).toBe(2);
    expect((initResult.entries['2'] as OntimeEvent).timeEnd).toBe(12);
    expect((initResult.entries['2'] as OntimeEvent).duration).toBe(10);

    expect((initResult.entries['3'] as OntimeEvent).timeStart).toBe(12);
    expect((initResult.entries['3'] as OntimeEvent).timeEnd).toBe(22);
    expect((initResult.entries['3'] as OntimeEvent).duration).toBe(10);
  });

  it('links times across events, reordered', () => {
    const rundown = makeRundown({
      order: ['1', '3', '2'],
      entries: {
        '1': makeOntimeEvent({ id: '1', timeStart: 1, timeEnd: 2 }),
        '3': makeOntimeEvent({ id: '3', timeStart: 21, timeEnd: 22, linkStart: true }),
        '2': makeOntimeEvent({ id: '2', timeStart: 11, timeEnd: 12, linkStart: true }),
      },
    });

    const initResult = processRundown(rundown, []);
    expect(initResult.order.length).toBe(3);
    expect((initResult.entries['3'] as OntimeEvent).timeStart).toBe(2);
  });

  it('calculates total duration', () => {
    const rundown = makeRundown({
      order: ['1', '2', 'skipped', '3'],
      entries: {
        '1': makeOntimeEvent({ id: '1', timeStart: 100, timeEnd: 200, duration: 100 }),
        '2': makeOntimeEvent({ id: '2', timeStart: 200, timeEnd: 300, duration: 100 }),
        skipped: makeOntimeEvent({ id: 'skipped', skip: true, timeStart: 300, timeEnd: 400, duration: 100 }),
        '3': makeOntimeEvent({ id: '2', timeStart: 400, timeEnd: 500, duration: 100 }),
      },
    });

    const initResult = processRundown(rundown, []);
    expect(initResult.order.length).toBe(4);
    expect(initResult.totalDuration).toBe(500 - 100);
  });

  it('calculates total duration with 0 duration events without causing a next day', () => {
    const rundown = makeRundown({
      order: ['1', '2', 'skipped', '3'],
      entries: {
        '1': makeOntimeEvent({ id: '1', timeStart: 100, timeEnd: 100, duration: 0 }),
        '2': makeOntimeEvent({ id: '2', timeStart: 100, timeEnd: 300, duration: 200 }),
        skipped: makeOntimeEvent({ id: 'skipped', skip: true, timeStart: 300, timeEnd: 400, duration: 0 }),
        '3': makeOntimeEvent({ id: '2', timeStart: 400, timeEnd: 500, duration: 100 }),
      },
    });

    const initResult = processRundown(rundown, []);
    expect(initResult.order.length).toBe(4);
    expect(initResult.totalDuration).toBe(500 - 100);
  });

  it('skipped events do not advance day offsets or affect gaps', () => {
    const rundown = makeRundown({
      order: ['1', 'skipped', '2'],
      entries: {
        '1': makeOntimeEvent({
          id: '1',
          timeStart: 22 * MILLIS_PER_HOUR + 30 * MILLIS_PER_MINUTE, // 22:30:00
          timeEnd: 30 * MILLIS_PER_MINUTE, // 00:30:00
          duration: 2 * MILLIS_PER_HOUR, // 02:00:00
        }),
        skipped: makeOntimeEvent({
          id: 'skipped',
          skip: true,
          timeStart: 22 * MILLIS_PER_HOUR + 30 * MILLIS_PER_MINUTE, // 22:30:00
          timeEnd: 30 * MILLIS_PER_MINUTE, // 00:30:00
          duration: 2 * MILLIS_PER_HOUR, // 02:00:00
        }),
        '2': makeOntimeEvent({
          id: '2',
          timeStart: 30 * MILLIS_PER_MINUTE, // 00:30:00
          timeEnd: 8 * MILLIS_PER_HOUR + 30 * MILLIS_PER_MINUTE, // 08:30:00
          duration: 8 * MILLIS_PER_HOUR, // 08:00:00
        }),
      },
    });

    const initResult = processRundown(rundown, []);

    expect((initResult.entries.skipped as OntimeEvent).dayOffset).toBe(0);
    expect((initResult.entries.skipped as OntimeEvent).gap).toBe(0);
    expect((initResult.entries['2'] as OntimeEvent).dayOffset).toBe(1);
    expect((initResult.entries['2'] as OntimeEvent).gap).toBe(0);
  });

  it('an event without a duration never moves the events after it to the next day', () => {
    const rundown = makeRundown({
      order: ['a', 'cue', 'b'],
      entries: {
        a: makeOntimeEvent({
          id: 'a',
          timeStart: 10 * MILLIS_PER_HOUR,
          timeEnd: 11 * MILLIS_PER_HOUR,
          duration: MILLIS_PER_HOUR,
        }),
        // an untimed placeholder at 00:00
        cue: makeOntimeEvent({ id: 'cue', timeStart: 0, timeEnd: 0, duration: 0 }),
        b: makeOntimeEvent({
          id: 'b',
          timeStart: 11 * MILLIS_PER_HOUR,
          timeEnd: 12 * MILLIS_PER_HOUR,
          duration: MILLIS_PER_HOUR,
        }),
      },
    });

    const initResult = processRundown(rundown, []);

    expect((initResult.entries.cue as OntimeEvent).dayOffset).toBe(0);
    expect((initResult.entries.b as OntimeEvent).dayOffset).toBe(0);
    expect(initResult.totalDays).toBe(0);
  });

  it.each([
    // [a from, to], cue at, b from: the days of the cue and of b
    ['at the midnight an event ends on', 23, 24, 0, 0, 1, 1],
    ['when an event from the day before ends', 23, 24.5, 0.5, 0.5, 1, 1],
    ['during an event from the day before', 23, 25, 0.5, 1, 1, 1],
    ['before midnight, during an event which crosses it', 23, 25, 23.5, 1, 0, 1],
    ['which is a placeholder, before an event of the evening', 20, 25, 0, 21, 1, 0],
  ])('an event without a duration %s is on the day it starts', (_, from, to, at, next, cueDay, nextDay) => {
    const makeEvent = (id: string, start: number, end: number) =>
      makeOntimeEvent({
        id,
        timeStart: start * MILLIS_PER_HOUR,
        timeEnd: (end % 24) * MILLIS_PER_HOUR,
        duration: (end - start) * MILLIS_PER_HOUR,
      });
    const process = (order: string[]) =>
      processRundown(
        makeRundown({
          order,
          entries: { a: makeEvent('a', from, to), cue: makeEvent('cue', at, at), b: makeEvent('b', next, next + 1) },
        }),
        [],
      );

    const { entries, totalDays, totalDuration } = process(['a', 'cue', 'b']);
    expect(entries).toMatchObject({ cue: { dayOffset: cueDay }, b: { dayOffset: nextDay } });

    // the events around it are as they would be without it
    const without = process(['a', 'b']);
    expect({ totalDays, totalDuration }).toEqual({
      totalDays: without.totalDays,
      totalDuration: without.totalDuration,
    });
    expect(entries.b).toEqual(without.entries.b);
  });

  it('an event without a duration does not hide a day break from the events after it', () => {
    const rundown = makeRundown({
      order: ['a', 'cue', 'b'],
      entries: {
        a: makeOntimeEvent({
          id: 'a',
          timeStart: 10 * MILLIS_PER_HOUR,
          timeEnd: 11 * MILLIS_PER_HOUR,
          duration: MILLIS_PER_HOUR,
        }),
        cue: makeOntimeEvent({
          id: 'cue',
          timeStart: 12 * MILLIS_PER_HOUR,
          timeEnd: 12 * MILLIS_PER_HOUR,
          duration: 0,
        }),
        // starts before a, so on the next day
        b: makeOntimeEvent({
          id: 'b',
          timeStart: 9 * MILLIS_PER_HOUR,
          timeEnd: 9 * MILLIS_PER_HOUR + 30 * MILLIS_PER_MINUTE,
          duration: 30 * MILLIS_PER_MINUTE,
        }),
      },
    });

    const initResult = processRundown(rundown, []);

    expect((initResult.entries.cue as OntimeEvent).dayOffset).toBe(0);
    expect((initResult.entries.b as OntimeEvent).dayOffset).toBe(1);
    expect(initResult.totalDays).toBe(1);
  });

  it('calculates total duration across days with gap', () => {
    const rundown = makeRundown({
      order: ['1', '2', '3'],
      entries: {
        '1': makeOntimeEvent({
          id: '1',
          timeStart: 9 * MILLIS_PER_HOUR,
          timeEnd: 23 * MILLIS_PER_HOUR,
          duration: (23 - 9) * MILLIS_PER_HOUR,
        }),
        '2': makeOntimeEvent({
          id: '2',
          timeStart: 9 * MILLIS_PER_HOUR,
          timeEnd: 23 * MILLIS_PER_HOUR,
          duration: (23 - 9) * MILLIS_PER_HOUR,
        }),
        '3': makeOntimeEvent({
          id: '2',
          timeStart: 9 * MILLIS_PER_HOUR,
          timeEnd: 23 * MILLIS_PER_HOUR,
          duration: (23 - 9) * MILLIS_PER_HOUR,
        }),
      },
    });

    const initResult = processRundown(rundown, []);
    expect(initResult.totalDuration).toBe((23 - 9 + 48) * MILLIS_PER_HOUR);
  });

  it('calculates total duration across days', () => {
    const rundown = makeRundown({
      order: ['1', '2'],
      entries: {
        '1': makeOntimeEvent({
          id: '1',
          timeStart: 12 * MILLIS_PER_HOUR,
          timeEnd: 22 * MILLIS_PER_HOUR,
          duration: 10 * MILLIS_PER_HOUR,
        }),
        '2': makeOntimeEvent({
          id: '2',
          timeStart: 22 * MILLIS_PER_HOUR,
          timeEnd: 8 * MILLIS_PER_HOUR,
          duration: (24 - 22 + 8) * MILLIS_PER_HOUR,
        }),
      },
    });

    const initResult = processRundown(rundown, []);
    const expectedDuration = 8 * MILLIS_PER_HOUR + (dayInMs - 12 * MILLIS_PER_HOUR);
    expect(initResult.totalDuration).toBe(expectedDuration);
  });

  it('handles updating event sequence', () => {
    const rundown = makeRundown({
      order: ['1', '2', '3'],
      entries: {
        '1': makeOntimeEvent({
          id: '1',
          timeStart: 0,
          timeEnd: 600000,
          duration: 600000,
          timeStrategy: TimeStrategy.LockDuration,
          linkStart: false,
        }),
        '2': makeOntimeEvent({
          id: '2',
          timeStart: 600000,
          timeEnd: 601000,
          duration: 85801000, // <------------- value out of sync
          timeStrategy: TimeStrategy.LockEnd,
          linkStart: true,
        }),
        '3': makeOntimeEvent({
          id: '3',
          timeStart: 100, // <------------- value out of sync
          timeEnd: 602000,
          duration: 0,
          timeStrategy: TimeStrategy.LockEnd,
          linkStart: true,
        }),
      },
    });

    const initResult = processRundown(rundown, []);
    expect(initResult.entries).toMatchObject({
      '1': {
        timeStart: 0,
        timeEnd: 600000,
        duration: 600000,
        timeStrategy: 'lock-duration',
        linkStart: false,
      },
      '2': {
        timeStart: 600000,
        timeEnd: 601000,
        duration: 1000,
        timeStrategy: 'lock-end',
        linkStart: true,
      },
      '3': {
        timeStart: 601000,
        timeEnd: 602000,
        duration: 1000,
        timeStrategy: 'lock-end',
        linkStart: true,
      },
    });
  });

  describe('custom properties feature', () => {
    it('creates a map of custom properties', () => {
      const customProperties: CustomFields = [
        makeCustomField({ label: 'lighting', colour: 'red' }),
        makeCustomField({ label: 'sound', colour: 'red' }),
      ];

      const rundown = makeRundown({
        order: ['1', '2'],
        entries: {
          '1': makeOntimeEvent({
            id: '1',
            custom: {
              lighting: 'event 1 lx',
            },
          }),
          '2': makeOntimeEvent({
            id: '2',
            custom: {
              lighting: 'event 2 lx',
              sound: 'event 2 sound',
            },
          }),
        },
      });
      const initResult = processRundown(rundown, customProperties);
      expect(initResult.order.length).toBe(2);
      expect((initResult.entries['1'] as OntimeEvent).custom).toMatchObject({ lighting: 'event 1 lx' });
      expect((initResult.entries['2'] as OntimeEvent).custom).toMatchObject({
        lighting: 'event 2 lx',
        sound: 'event 2 sound',
      });
    });
  });
  describe('handle of event groups', () => {
    it('correctly parses group metadata', () => {
      const rundown = makeRundown({
        order: ['1'],
        entries: {
          '1': makeOntimeGroup({ id: '1', entries: ['100', '200', '300'] }),
          '100': makeOntimeEvent({ id: '100', timeStart: 100, timeEnd: 200, duration: 100, linkStart: false }),
          '200': makeOntimeEvent({ id: '200', timeStart: 200, timeEnd: 300, duration: 100 }),
          '300': makeOntimeEvent({ id: '300', timeStart: 300, timeEnd: 400, duration: 100 }),
        },
      });
      const generatedRundown = processRundown(rundown, []);

      expect(generatedRundown.order).toMatchObject(['1']);
      expect(generatedRundown.totalDuration).toBe(300);
      expect(generatedRundown.totalDelay).toBe(0);
      expect(generatedRundown.entries).toMatchObject({
        '1': {
          type: SupportedEntry.Group,
          entries: ['100', '200', '300'],
          timeStart: 100,
          timeEnd: 400,
          duration: 300,
          isFirstLinked: false,
        },
        '100': { type: SupportedEntry.Event, parent: '1' },
        '200': { type: SupportedEntry.Event, parent: '1' },
        '300': { type: SupportedEntry.Event, parent: '1' },
      });
    });

    it('treats groups as invisible for gap calculations', () => {
      const rundown = makeRundown({
        order: ['0', '1', '2', '3'],
        entries: {
          '0': makeOntimeEvent({ id: '0', timeStart: 0, timeEnd: 10, duration: 10, linkStart: false }),
          '1': makeOntimeGroup({ id: '1', entries: ['101', '102', '103'] }),
          '101': makeOntimeEvent({ id: '101', timeStart: 100, timeEnd: 200, duration: 100, linkStart: false }),
          '102': makeOntimeEvent({ id: '102', timeStart: 200, timeEnd: 300, duration: 100, linkStart: true }),
          '103': makeOntimeEvent({ id: '103', timeStart: 300, timeEnd: 400, duration: 100, linkStart: true }),
          '2': makeOntimeGroup({ id: '2', entries: ['201', '202', '203'] }),
          '201': makeOntimeEvent({ id: '201', timeStart: 500, timeEnd: 600, duration: 100, linkStart: false }),
          '202': makeOntimeEvent({ id: '202', timeStart: 600, timeEnd: 700, duration: 100, linkStart: true }),
          '203': makeOntimeEvent({ id: '203', timeStart: 700, timeEnd: 800, duration: 100, linkStart: true }),
          '3': makeOntimeGroup({ id: '3', entries: ['301', '302', '303'] }),
          '301': makeOntimeEvent({ id: '301', timeStart: 900, timeEnd: 1000, duration: 100, linkStart: false }),
          '302': makeOntimeEvent({ id: '302', timeStart: 1000, timeEnd: 1100, duration: 100, linkStart: true }),
          '303': makeOntimeEvent({ id: '303', timeStart: 1100, timeEnd: 1200, duration: 100, linkStart: true }),
        },
      });
      const generatedRundown = processRundown(rundown, []);

      expect(generatedRundown.order).toMatchObject(['0', '1', '2', '3']);
      expect(generatedRundown.totalDuration).toBe(1200);
      expect(generatedRundown.totalDelay).toBe(0);
      expect(generatedRundown.entries).toMatchObject({
        '0': { type: SupportedEntry.Event, parent: null },
        '1': {
          type: SupportedEntry.Group,
          entries: ['101', '102', '103'],
          timeStart: 100,
          timeEnd: 400,
          duration: 300,
          isFirstLinked: false,
        },
        '101': { parent: '1', gap: 90, linkStart: false },
        '102': { parent: '1' },
        '103': { parent: '1' },
        '2': {
          type: SupportedEntry.Group,
          entries: ['201', '202', '203'],
          timeStart: 500,
          timeEnd: 800,
          duration: 300,
          isFirstLinked: false,
        },
        '201': { id: '201', timeStart: 500, timeEnd: 600, duration: 100, gap: 100, linkStart: false },
        '202': { id: '202', timeStart: 600, timeEnd: 700, duration: 100 },
        '203': { id: '203', timeStart: 700, timeEnd: 800, duration: 100 },
        '3': {
          type: SupportedEntry.Group,
          entries: ['301', '302', '303'],
          timeStart: 900,
          timeEnd: 1200,
          duration: 300,
          isFirstLinked: false,
        },
        '301': { id: '301', timeStart: 900, timeEnd: 1000, duration: 100, gap: 100, linkStart: false },
        '302': { id: '302', timeStart: 1000, timeEnd: 1100, duration: 100 },
        '303': { id: '303', timeStart: 1100, timeEnd: 1200, duration: 100 },
      });
    });

    it('leaves the gap before the group out of its duration when the group opens with a non-playable entry', () => {
      const rundown = makeRundown({
        order: ['0', '1'],
        entries: {
          '0': makeOntimeEvent({ id: '0', timeStart: 0, timeEnd: 10, duration: 10 }),
          '1': makeOntimeGroup({ id: '1', entries: ['milestone', '101', '102'] }),
          milestone: makeOntimeMilestone({ id: 'milestone' }),
          '101': makeOntimeEvent({ id: '101', timeStart: 100, timeEnd: 200, duration: 100, linkStart: false }),
          '102': makeOntimeEvent({ id: '102', timeStart: 250, timeEnd: 350, duration: 100, linkStart: false }),
        },
      });
      const { entries } = processRundown(rundown, []);

      expect(entries['101']).toMatchObject({ gap: 90 });
      expect(entries['1']).toMatchObject({ timeStart: 100, timeEnd: 350, duration: 250 });
    });

    describe('spans a group from its first start to the end which is furthest', () => {
      const at = (hours: number, minutes = 0) => (hours * 60 + minutes) * MILLIS_PER_MINUTE;
      const event = (id: string, timeStart: number, duration: number, patch: Partial<OntimeEvent> = {}) =>
        makeOntimeEvent({ id, timeStart, timeEnd: (timeStart + duration) % dayInMs, duration, ...patch });

      function processGroup(nested: OntimeEntry[], before: OntimeEvent[] = []) {
        const rundown = makeRundown({
          order: [...before.map(({ id }) => id), 'group'],
          entries: {
            group: makeOntimeGroup({ id: 'group', entries: nested.map(({ id }) => id) }),
            ...Object.fromEntries([...before, ...nested].map((entry) => [entry.id, entry])),
          },
        });
        return processRundown(rundown, []).entries.group;
      }

      it('when an event is contained in a longer one', () => {
        const group = processGroup([
          event('workshop', at(11, 15), at(0, 45)),
          event('short talk', at(11, 20), at(0, 15)),
          event('closing talk', at(11, 40), at(0, 30)),
        ]);

        expect(group).toMatchObject({ timeStart: at(11, 15), timeEnd: at(12, 10), duration: at(0, 55) });
      });

      it('when the last event is contained in a longer one', () => {
        const group = processGroup([event('a', at(10), at(2)), event('b', at(10, 30), at(0, 30))]);

        expect(group).toMatchObject({ timeStart: at(10), timeEnd: at(12), duration: at(2) });
      });

      it('when an event before the group ends after the events in it', () => {
        const group = processGroup(
          [event('a', at(10), at(0, 30)), event('b', at(10, 30), at(0, 30))],
          [event('before', at(9), at(3))],
        );

        expect(group).toMatchObject({ timeStart: at(10), timeEnd: at(11), duration: at(1) });
      });

      it('when it runs over midnight and into several days', () => {
        const group = processGroup([
          event('night', at(23), at(3)),
          event('contained', at(23, 30), at(1)),
          event('next night', at(22), at(4)),
        ]);

        expect(group).toMatchObject({ timeStart: at(23), timeEnd: at(2), duration: at(27) });
      });

      it('when a cue without a duration is planned before the events around it', () => {
        const group = processGroup([event('a', at(10), at(1)), event('cue', at(9), 0)]);

        expect(group).toMatchObject({ timeStart: at(10), timeEnd: at(11), duration: at(1) });
      });

      it('leaving out skipped events and delays', () => {
        const group = processGroup([
          event('skipped first', at(8), at(1), { skip: true }),
          event('a', at(10), at(2)),
          makeOntimeDelay({ id: 'delay', duration: at(0, 10) }),
          event('b', at(10, 30), at(0, 30)),
          event('skipped last', at(12), at(1), { skip: true }),
        ]);

        expect(group).toMatchObject({ timeStart: at(10), timeEnd: at(12), duration: at(2) });
      });
    });
  });
});

describe('rundownMutation.add()', () => {
  test('adds an event to an empty rundown', () => {
    const mockEvent = makeOntimeEvent({ id: 'mock', cue: 'mock' });
    const rundown = makeRundown({});

    rundownMutation.add(rundown, mockEvent, null, null, null);

    expect(rundown.order.length).toBe(1);
    expect(rundown.entries['mock']).toMatchObject(mockEvent);
  });

  test('adds an event at the end if no afterId is given', () => {
    const mockEvent = makeOntimeEvent({ id: 'mock', cue: 'mock' });
    const rundown = makeRundown({
      flatOrder: ['1'],
      order: ['1'],
      entries: {
        '1': makeOntimeEvent({ id: '1', cue: '1' }),
      },
    });

    rundownMutation.add(rundown, mockEvent, null, null, null);

    expect(rundown.order).toStrictEqual(['1', 'mock']);
    expect(rundown.flatOrder).toStrictEqual(['1', 'mock']);
    expect(rundown.entries['mock']).toMatchObject(mockEvent);
  });

  test('adds an event at the end of the group if parent is provided but no after', () => {
    const mockEvent = makeOntimeEvent({ id: 'mock', cue: 'mock' });
    const rundown = makeRundown({
      flatOrder: ['1', '1a'],
      order: ['1'],
      entries: {
        '1': makeOntimeGroup({ id: '1', entries: ['1a'] }),
        '1a': makeOntimeEvent({ id: '1a', parent: '1' }),
      },
    });

    rundownMutation.add(rundown, mockEvent, rundown.entries['1'] as OntimeGroup, null, null);

    expect(rundown.order).toStrictEqual(['1']);
    expect(rundown.flatOrder).toStrictEqual(['1', '1a', 'mock']);
    expect(rundown.entries['mock']).toMatchObject(mockEvent);
  });

  test('adds an event at the a given location inside a group', () => {
    const mockEvent = makeOntimeEvent({ id: 'mock', cue: 'mock' });
    const rundown = makeRundown({
      flatOrder: ['1', '1a'],
      order: ['1'],
      entries: {
        '1': makeOntimeGroup({ id: '1', entries: ['1a'] }),
        '1a': makeOntimeEvent({ id: '1a', parent: '1' }),
      },
    });

    rundownMutation.add(rundown, mockEvent, rundown.entries['1'] as OntimeGroup, '1a', null);

    expect(rundown.order).toStrictEqual(['1']);
    expect(rundown.flatOrder).toStrictEqual(['1', '1a', 'mock']);
    expect(rundown.entries['mock']).toMatchObject(mockEvent);
  });
});

describe('rundownMutation.edit()', () => {
  test('edits an event in the rundown', () => {
    const mockEvent = makeOntimeEvent({ id: 'mock', cue: 'mock' });
    const mockEventPatch = { id: 'mock', cue: 'patched' };
    const rundown = makeRundown({
      order: ['mock'],
      entries: {
        mock: mockEvent,
      },
    });

    const entry = rundownMutation.edit(rundown, mockEventPatch);

    expect(rundown.order.length).toBe(1);
    expect(entry).toMatchObject({
      id: 'mock',
      cue: 'patched',
      type: SupportedEntry.Event,
    });
  });
});

describe('rundownMutation.remove()', () => {
  it('deletes an event from the rundown', () => {
    const rundown = makeRundown({
      order: ['1', '2', '3'],
      entries: {
        '1': makeOntimeEvent({ id: '1', cue: 'mock' }),
        '2': makeOntimeEvent({ id: '2', cue: 'mock' }),
        '3': makeOntimeEvent({ id: '3', cue: 'mock' }),
      },
    });

    rundownMutation.remove(rundown, rundown.entries['2']);

    expect(rundown.order).toStrictEqual(['1', '3']);
    expect(rundown.entries['1']).not.toBeUndefined();
    expect(rundown.entries['2']).toBeUndefined();
    expect(rundown.entries['3']).not.toBeUndefined();
  });

  it('deletes a group and its children', () => {
    const rundown = makeRundown({
      order: ['1', '4'],
      entries: {
        '1': makeOntimeGroup({ id: '1', entries: ['2', '3'] }),
        '2': makeOntimeEvent({ id: '2', parent: '1' }),
        '3': makeOntimeDelay({ id: '3', parent: '1' }),
        '4': makeOntimeEvent({ id: '4', parent: null }),
      },
    });

    rundownMutation.remove(rundown, rundown.entries['1']);

    expect(rundown.order).toStrictEqual(['4']);
    expect(rundown.entries).not.toHaveProperty('1');
    expect(rundown.entries).not.toHaveProperty('2');
    expect(rundown.entries).not.toHaveProperty('3');
    expect(rundown.entries['4']).toMatchObject({
      parent: null,
    });
  });

  it('deletes a nested event and its reference in the parent', () => {
    const rundown = makeRundown({
      order: ['1', '4'],
      entries: {
        '1': makeOntimeGroup({ id: '1', entries: ['2', '3'] }),
        '2': makeOntimeEvent({ id: '2', parent: '1' }),
        '3': makeOntimeDelay({ id: '3', parent: '1' }),
        '4': makeOntimeEvent({ id: '4', parent: null }),
      },
    });

    rundownMutation.remove(rundown, rundown.entries['2']);

    expect(rundown.order).toStrictEqual(['1', '4']);
    expect(rundown.entries).not.toHaveProperty('2');
    expect(rundown.entries['1']).toMatchObject({
      entries: ['3'],
    });
  });
});

describe('rundownMutation.removeAll()', () => {
  test('deletes all events from the rundown', () => {
    const rundown = makeRundown({
      order: ['1', '2', '3'],
      entries: {
        '1': makeOntimeEvent({ id: '1', cue: 'mock' }),
        '2': makeOntimeEvent({ id: '2', cue: 'mock' }),
        '3': makeOntimeEvent({ id: '3', cue: 'mock' }),
      },
    });

    rundownMutation.removeAll(rundown);

    expect(rundown.order).toStrictEqual([]);
    expect(rundown.entries['1']).toBeUndefined();
    expect(rundown.entries['2']).toBeUndefined();
    expect(rundown.entries['3']).toBeUndefined();
  });
});

describe('rundownMutation.renumber()', () => {
  it('sets cues from integer start and increment with no fractional part', () => {
    const rundown = makeRundown({
      order: ['a', 'b', 'c'],
      entries: {
        a: makeOntimeEvent({ id: 'a', cue: 'old-a' }),
        b: makeOntimeEvent({ id: 'b', cue: 'old-b' }),
        c: makeOntimeEvent({ id: 'c', cue: 'old-c' }),
      },
    });

    rundownMutation.renumber(
      rundown,
      ['a', 'b', 'c'],
      'Q',
      { integer: 10, faction: 0, precision: 0 },
      { integer: 2, faction: 0, precision: 0 },
    );

    expect((rundown.entries['a'] as OntimeEvent).cue).toBe('Q10');
    expect((rundown.entries['b'] as OntimeEvent).cue).toBe('Q12');
    expect((rundown.entries['c'] as OntimeEvent).cue).toBe('Q14');
  });

  it('pads fractional segment to maxPrecision and steps faction by increment', () => {
    const rundown = makeRundown({
      order: ['a', 'b', 'c', 'd'],
      entries: {
        a: makeOntimeEvent({ id: 'a' }),
        b: makeOntimeEvent({ id: 'b' }),
        c: makeOntimeEvent({ id: 'c' }),
        d: makeOntimeEvent({ id: 'd' }),
      },
    });

    rundownMutation.renumber(
      rundown,
      ['a', 'b', 'c', 'd'],
      '',
      { integer: 1, faction: 0, precision: 2 },
      { integer: 0, faction: 25, precision: 2 },
    );

    expect((rundown.entries['a'] as OntimeEvent).cue).toBe('1.00');
    expect((rundown.entries['b'] as OntimeEvent).cue).toBe('1.25');
    expect((rundown.entries['c'] as OntimeEvent).cue).toBe('1.50');
    expect((rundown.entries['d'] as OntimeEvent).cue).toBe('1.75');
  });

  it('throws when an id is not an event', () => {
    const rundown = makeRundown({
      order: ['e', 'd'],
      entries: {
        e: makeOntimeEvent({ id: 'e' }),
        d: makeOntimeDelay({ id: 'd' }),
      },
    });

    expect(() =>
      rundownMutation.renumber(
        rundown,
        ['e', 'd'],
        'X',
        { integer: 1, faction: 0, precision: 0 },
        { integer: 1, faction: 0, precision: 0 },
      ),
    ).toThrowError('A given id was not an event');
  });

  it('handles mixed precision', () => {
    const rundown = makeRundown({
      order: ['a', 'b', 'c', 'd'],
      entries: {
        a: makeOntimeEvent({ id: 'a' }),
        b: makeOntimeEvent({ id: 'b' }),
        c: makeOntimeEvent({ id: 'c' }),
        d: makeOntimeEvent({ id: 'd' }),
      },
    });

    const inc = { integer: 0, faction: 5, precision: 1 }; // 0.5
    const start = { integer: 1, faction: 5, precision: 2 }; // 1.05

    rundownMutation.renumber(rundown, ['a', 'b', 'c', 'd'], 'X', start, inc);

    expect((rundown.entries['a'] as OntimeEvent).cue).toBe('X1.05');
    expect((rundown.entries['b'] as OntimeEvent).cue).toBe('X1.55');
    expect((rundown.entries['c'] as OntimeEvent).cue).toBe('X1.105');
    expect((rundown.entries['d'] as OntimeEvent).cue).toBe('X1.155');
  });
});

describe('rundownMutation.reorder()', () => {
  it('moves an event into a group', () => {
    const rundown = makeRundown({
      order: ['1', '2', '3'],
      entries: {
        '1': makeOntimeGroup({ id: '1', entries: [] }),
        '2': makeOntimeEvent({ id: '2', parent: null }),
        '3': makeOntimeEvent({ id: '3', parent: null }),
      },
    });

    rundownMutation.reorder(rundown, rundown.entries['3'], rundown.entries['1'], 'insert');

    expect(rundown.order).toStrictEqual(['1', '2']);
    expect(rundown.entries['1']).toMatchObject({
      entries: ['3'],
    });
    expect(rundown.entries['3']).toMatchObject({
      parent: '1',
    });
  });

  it('adds an event into a group', () => {
    const rundown = makeRundown({
      order: ['1', '2'],
      flatOrder: ['1', '11', '2'],
      entries: {
        '1': makeOntimeGroup({ id: '1', entries: ['11'] }),
        '11': makeOntimeEvent({ id: '11', parent: '1' }),
        '2': makeOntimeEvent({ id: '2', parent: null }),
      },
    });

    rundownMutation.reorder(rundown, rundown.entries['2'], rundown.entries['11'], 'before');

    expect(rundown.order).toStrictEqual(['1']);
    expect(rundown.entries['1']).toMatchObject({
      entries: ['2', '11'],
    });
    expect(rundown.entries['2']).toMatchObject({
      parent: '1',
    });
  });

  it('moves an event after another', () => {
    const rundown = makeRundown({
      order: ['1', '2', '3'],
      flatOrder: ['1', '2', '3'],
      entries: {
        '1': makeOntimeEvent({ id: '1', cue: 'data1' }),
        '2': makeOntimeEvent({ id: '2', cue: 'data2' }),
        '3': makeOntimeEvent({ id: '3', cue: 'data3' }),
      },
    });

    // move first event to the end
    rundownMutation.reorder(rundown, rundown.entries['1'], rundown.entries['2'], 'after');

    expect(rundown.order).toStrictEqual(['2', '1', '3']);
  });

  it('moves an event before another', () => {
    const rundown = makeRundown({
      order: ['1', '2', '3'],
      flatOrder: ['1', '2', '3'],
      entries: {
        '1': makeOntimeEvent({ id: '1', cue: 'data1' }),
        '2': makeOntimeEvent({ id: '2', cue: 'data2' }),
        '3': makeOntimeEvent({ id: '3', cue: 'data3' }),
      },
    });

    // move last event to the beginning
    rundownMutation.reorder(rundown, rundown.entries['3'], rundown.entries['1'], 'before');

    expect(rundown.order).toStrictEqual(['3', '1', '2']);
  });

  it('moves an event before a later event', () => {
    const rundown = makeRundown({
      order: ['1', '2', '3'],
      flatOrder: ['1', '2', '3'],
      entries: {
        '1': makeOntimeEvent({ id: '1' }),
        '2': makeOntimeEvent({ id: '2' }),
        '3': makeOntimeEvent({ id: '3' }),
      },
    });

    // ie: cut the first event and paste it above the last
    rundownMutation.reorder(rundown, rundown.entries['1'], rundown.entries['3'], 'before');

    expect(rundown.order).toStrictEqual(['2', '1', '3']);
  });

  it('keeps the order when an event is moved before the event that already follows it', () => {
    const rundown = makeRundown({
      order: ['1', '2', '3'],
      flatOrder: ['1', '2', '3'],
      entries: {
        '1': makeOntimeEvent({ id: '1' }),
        '2': makeOntimeEvent({ id: '2' }),
        '3': makeOntimeEvent({ id: '3' }),
      },
    });

    // ie: a repeated request from a client that has not yet seen the previous move
    rundownMutation.reorder(rundown, rundown.entries['2'], rundown.entries['3'], 'before');

    expect(rundown.order).toStrictEqual(['1', '2', '3']);
  });

  it('moves an event out and before a group', () => {
    const rundown = makeRundown({
      order: ['1', '2'],
      flatOrder: ['1', '11', '2'],
      entries: {
        '1': makeOntimeGroup({ id: '1', entries: ['11'] }),
        '11': makeOntimeEvent({ id: '11', parent: '1' }),
        '2': makeOntimeEvent({ id: '2', parent: null }),
      },
    });

    rundownMutation.reorder(rundown, rundown.entries['11'], rundown.entries['2'], 'before');

    expect(rundown.order).toStrictEqual(['1', '11', '2']);
    expect(rundown.entries['1']).toMatchObject({
      entries: [],
    });
    expect(rundown.entries['11']).toMatchObject({
      parent: null,
    });
    expect(rundown.entries['2']).toMatchObject({
      parent: null,
    });
  });

  it('moves an event out and after a group', () => {
    const rundown = makeRundown({
      order: ['1', 'group', '2'],
      flatOrder: ['1', 'group', '11', '2'],
      entries: {
        '1': makeOntimeEvent({ id: '1', parent: null }),
        group: makeOntimeGroup({ id: 'group', entries: ['11'] }),
        '11': makeOntimeEvent({ id: '11', parent: 'group' }),
        '2': makeOntimeEvent({ id: '2', parent: null }),
      },
    });

    rundownMutation.reorder(rundown, rundown.entries['11'], rundown.entries['group'], 'after');

    expect(rundown.order).toStrictEqual(['1', 'group', '11', '2']);
    expect(rundown.entries['group']).toMatchObject({
      entries: [],
    });
    expect(rundown.entries['11']).toMatchObject({
      parent: null,
    });
    expect(rundown.entries['2']).toMatchObject({
      parent: null,
    });
  });

  it('moves an event between groups', () => {
    const rundown = makeRundown({
      order: ['1', '2'],
      flatOrder: ['1', '11', '2', '22'],
      entries: {
        '1': makeOntimeGroup({ id: '1', entries: ['11'] }),
        '11': makeOntimeEvent({ id: '11', parent: '1' }),
        '2': makeOntimeGroup({ id: '2', entries: ['22'] }),
        '22': makeOntimeEvent({ id: '22', parent: '2' }),
      },
    });

    rundownMutation.reorder(rundown, rundown.entries['11'], rundown.entries['22'], 'before');

    expect(rundown.order).toStrictEqual(['1', '2']);
    expect(rundown.entries['1']).toMatchObject({
      entries: [],
    });
    expect(rundown.entries['2']).toMatchObject({
      entries: ['11', '22'],
    });
    expect(rundown.entries['11']).toMatchObject({
      parent: '2',
    });
  });

  it('moves an event into an empty group', () => {
    const rundown = makeRundown({
      order: ['1', '2'],
      flatOrder: ['1', '2', '22'],
      entries: {
        '1': makeOntimeGroup({ id: '1', entries: [] }),
        '2': makeOntimeGroup({ id: '2', entries: ['22'] }),
        '22': makeOntimeEvent({ id: '22', parent: '2' }),
      },
    });

    rundownMutation.reorder(rundown, rundown.entries['22'], rundown.entries['1'], 'insert');

    expect(rundown.order).toStrictEqual(['1', '2']);
    expect(rundown.entries['1']).toMatchObject({
      entries: ['22'],
    });
    expect(rundown.entries['2']).toMatchObject({
      entries: [],
    });
    expect(rundown.entries['22']).toMatchObject({
      parent: '1',
    });
  });

  it('moves an event out of a group (up)', () => {
    const rundown = makeRundown({
      order: ['1', '2'],
      flatOrder: ['1', '11', '2', '22'],
      entries: {
        '1': makeOntimeGroup({ id: '1', entries: ['11'] }),
        '11': makeOntimeEvent({ id: '11', parent: '1' }),
        '2': makeOntimeGroup({ id: '2', entries: ['22'] }),
        '22': makeOntimeEvent({ id: '22', parent: '2' }),
      },
    });

    rundownMutation.reorder(rundown, rundown.entries['22'], rundown.entries['2'], 'before');

    expect(rundown.order).toStrictEqual(['1', '22', '2']);
    // expect(newRundown.flatOrder).toStrictEqual(['1', '2', '11', '22']);
    // expect(changeList).toStrictEqual(['1', '2', '11', '22']);
    expect(rundown.entries['1']).toMatchObject({
      entries: ['11'],
    });
    expect(rundown.entries['11']).toMatchObject({
      parent: '1',
    });
    expect(rundown.entries['2']).toMatchObject({
      entries: [],
    });
    expect(rundown.entries['22']).toMatchObject({
      parent: null,
    });
  });

  it('moves an event out of a group (down)', () => {
    const rundown = makeRundown({
      order: ['1', '2'],
      flatOrder: ['1', '11', '2', '22'],
      entries: {
        '1': makeOntimeGroup({ id: '1', entries: ['11'] }),
        '11': makeOntimeEvent({ id: '11', parent: '1' }),
        '2': makeOntimeGroup({ id: '2', entries: ['22'] }),
        '22': makeOntimeEvent({ id: '22', parent: '2' }),
      },
    });

    rundownMutation.reorder(rundown, rundown.entries['11'], rundown.entries['1'], 'after');

    expect(rundown.order).toStrictEqual(['1', '11', '2']);
    expect(rundown.entries['1']).toMatchObject({
      entries: [],
    });
    expect(rundown.entries['11']).toMatchObject({
      parent: null,
    });
    expect(rundown.entries['2']).toMatchObject({
      entries: ['22'],
    });
    expect(rundown.entries['22']).toMatchObject({
      parent: '2',
    });
  });

  it('moves a group (up)', () => {
    const rundown = makeRundown({
      order: ['1', '2'],
      flatOrder: ['1', '11', '2', '22'],
      entries: {
        '1': makeOntimeGroup({ id: '1', entries: ['11'] }),
        '11': makeOntimeEvent({ id: '11', parent: '1' }),
        '2': makeOntimeGroup({ id: '2', entries: ['22'] }),
        '22': makeOntimeEvent({ id: '22', parent: '2' }),
      },
    });

    rundownMutation.reorder(rundown, rundown.entries['2'], rundown.entries['1'], 'before');

    expect(rundown.order).toStrictEqual(['2', '1']);
  });

  it('moves a group (down)', () => {
    const rundown = makeRundown({
      order: ['1', '2'],
      flatOrder: ['1', '11', '2', '22'],
      entries: {
        '1': makeOntimeGroup({ id: '1', entries: ['11'] }),
        '11': makeOntimeEvent({ id: '11', parent: '1' }),
        '2': makeOntimeGroup({ id: '2', entries: ['22'] }),
        '22': makeOntimeEvent({ id: '22', parent: '2' }),
      },
    });

    rundownMutation.reorder(rundown, rundown.entries['1'], rundown.entries['2'], 'after');

    expect(rundown.order).toStrictEqual(['2', '1']);
  });

  it.each([
    { destination: 'an entry of another group', id: '22', order: 'before' },
    { destination: 'an entry of another group', id: '22', order: 'after' },
    { destination: 'an entry of its own', id: '11', order: 'before' },
    { destination: 'another group', id: '2', order: 'insert' },
  ] as const)('refuses to move a group inside a group ($order $destination)', ({ id, order }) => {
    const rundown = makeRundown({
      order: ['1', '2'],
      flatOrder: ['1', '11', '2', '22'],
      entries: {
        '1': makeOntimeGroup({ id: '1', entries: ['11'] }),
        '11': makeOntimeEvent({ id: '11', parent: '1' }),
        '2': makeOntimeGroup({ id: '2', entries: ['22'] }),
        '22': makeOntimeEvent({ id: '22', parent: '2' }),
      },
    });
    const before = structuredClone(rundown);

    expect(() => rundownMutation.reorder(rundown, rundown.entries['1'], rundown.entries[id], order)).toThrow(
      'Cannot move a group into a group',
    );
    expect(rundown).toStrictEqual(before);
  });
});

describe('rundownMutation.applyDelay()', () => {
  // the crew was told the delayed times, making them permanent must not change them
  it.each([
    { name: 'a negative delay over a gap', order: ['1', 'delay', '2', '3'], duration: -5, starts: [0, 5, 25] },
    { name: 'a positive delay over a gap', order: ['1', 'delay', '2', '3'], duration: 15, starts: [0, 25, 35] },
    {
      name: 'a delay between a gap and its event, with an entry in between',
      order: ['1', '2', 'delay', 'milestone', '3'],
      duration: 15,
      starts: [0, 10, 35],
    },
    {
      name: 'a delay before a group which starts after a gap',
      order: ['1', '2', 'delay', 'group'],
      duration: 15,
      starts: [0, 10, 35],
    },
  ])('keeps the announced times of $name', ({ order, duration, starts }) => {
    const testRundown = makeRundown({
      order,
      entries: {
        '1': makeOntimeEvent({ id: '1', timeStart: 0, timeEnd: 10, duration: 10 }),
        '2': makeOntimeEvent({ id: '2', timeStart: 10, timeEnd: 20, duration: 10 }),
        '3': makeOntimeEvent({ id: '3', timeStart: 30, timeEnd: 40, duration: 10 }),
        delay: makeOntimeDelay({ id: 'delay', duration }),
        milestone: makeOntimeMilestone({ id: 'milestone' }),
        group: makeOntimeGroup({ id: 'group', entries: order.includes('group') ? ['3'] : [] }),
      },
    });
    const getEvents = (entries: Rundown['entries']) => ['1', '2', '3'].map((id) => entries[id] as OntimeEvent);

    rundownCache.init(testRundown, []);
    // applying reads the gaps, which processing works out
    testRundown.entries = processRundown(testRundown, []).entries;
    const announced = getEvents(testRundown.entries);
    expect(announced.map((event) => event.timeStart + event.delay)).toEqual(starts);

    rundownMutation.applyDelay(testRundown, testRundown.entries['delay'] as OntimeDelay);
    expect(getEvents(testRundown.entries).map((event) => event.timeStart)).toEqual(starts);
  });

  it('applies a positive delay to the rundown', () => {
    const testRundown = makeRundown({
      revision: 0,
      order: ['delay', '1', '2', '3', '4', '5'],
      entries: {
        delay: makeOntimeDelay({ id: 'delay', duration: 10 }),
        '1': makeOntimeEvent({ id: '1', timeStart: 0, timeEnd: 10, duration: 10 }),
        '2': makeOntimeEvent({ id: '2', timeStart: 10, timeEnd: 20, duration: 10, linkStart: true }),
        '3': makeOntimeGroup({ id: '3' }),
        '4': makeOntimeEvent({ id: '4', timeStart: 20, timeEnd: 30, duration: 10, linkStart: false }),
        '5': makeOntimeEvent({ id: '5', timeStart: 30, timeEnd: 40, duration: 10, linkStart: true }),
      },
    });

    rundownCache.init(testRundown, []);
    rundownMutation.applyDelay(testRundown, testRundown.entries['delay'] as OntimeDelay);

    expect(testRundown.entries).toMatchObject({
      '1': { id: '1', timeStart: 10, timeEnd: 20, duration: 10, revision: 2 },
      '2': { id: '2', timeStart: 20, timeEnd: 30, duration: 10, revision: 2, linkStart: true },
      '3': { id: '3' },
      '4': { id: '4', timeStart: 30, timeEnd: 40, duration: 10, revision: 2, linkStart: false },
      '5': { id: '5', timeStart: 40, timeEnd: 50, duration: 10, revision: 2, linkStart: true },
    });
  });

  it('keeps the deadline of a count to end event, which absorbs the delay', () => {
    const testRundown = makeRundown({
      revision: 0,
      order: ['delay', '1', '2', '3'],
      entries: {
        delay: makeOntimeDelay({ id: 'delay', duration: 10 }),
        '1': makeOntimeEvent({ id: '1', timeStart: 0, timeEnd: 10, duration: 10 }),
        '2': makeOntimeEvent({ id: '2', timeStart: 10, timeEnd: 50, duration: 40, linkStart: true, countToEnd: true }),
        '3': makeOntimeEvent({ id: '3', timeStart: 50, timeEnd: 60, duration: 10, linkStart: true }),
      },
    });

    rundownCache.init(testRundown, []);
    rundownMutation.applyDelay(testRundown, testRundown.entries['delay'] as OntimeDelay);

    expect(testRundown.entries).toMatchObject({
      '1': { timeStart: 10, timeEnd: 20, duration: 10 },
      '2': { timeStart: 20, timeEnd: 50, duration: 30, linkStart: true },
      '3': { timeStart: 50, timeEnd: 60, duration: 10, linkStart: true },
    });
  });

  it('moves a skipped count to end event like any other event, as the parser passes the delay on', () => {
    const testRundown = makeRundown({
      revision: 0,
      order: ['delay', '1', '2', '3'],
      entries: {
        delay: makeOntimeDelay({ id: 'delay', duration: 10 }),
        '1': makeOntimeEvent({ id: '1', timeStart: 0, timeEnd: 10, duration: 10 }),
        '2': makeOntimeEvent({
          id: '2',
          timeStart: 10,
          timeEnd: 50,
          duration: 40,
          linkStart: true,
          countToEnd: true,
          skip: true,
        }),
        '3': makeOntimeEvent({ id: '3', timeStart: 10, timeEnd: 20, duration: 10, linkStart: true }),
      },
    });

    rundownCache.init(testRundown, []);
    // the event after it is linked to the one which plays
    testRundown.entries = processRundown(testRundown, []).entries;
    expect(testRundown.entries['3']).toMatchObject({ timeStart: 10, delay: 10 });
    rundownMutation.applyDelay(testRundown, testRundown.entries['delay'] as OntimeDelay);

    expect(testRundown.entries).toMatchObject({
      '1': { timeStart: 10, timeEnd: 20 },
      '2': { timeStart: 20, timeEnd: 60 },
      '3': { timeStart: 20, timeEnd: 30, linkStart: true },
    });
  });

  it('a delay longer than a count to end event moves its start to the deadline and the rest passes on', () => {
    const testRundown = makeRundown({
      revision: 0,
      order: ['delay', '1', '2', '3'],
      entries: {
        delay: makeOntimeDelay({ id: 'delay', duration: 20 }),
        '1': makeOntimeEvent({ id: '1', timeStart: 0, timeEnd: 10, duration: 10 }),
        '2': makeOntimeEvent({ id: '2', timeStart: 10, timeEnd: 20, duration: 10, linkStart: true, countToEnd: true }),
        '3': makeOntimeEvent({ id: '3', timeStart: 20, timeEnd: 30, duration: 10, linkStart: true }),
      },
    });

    // the delay of a count to end event never starts it after its deadline
    const processed = processRundown(testRundown, []);
    expect(processed.entries['2']).toMatchObject({ delay: 10 });
    expect(processed.entries['3']).toMatchObject({ delay: 10 });

    rundownCache.init(testRundown, []);
    rundownMutation.applyDelay(testRundown, testRundown.entries['delay'] as OntimeDelay);

    expect(testRundown.entries).toMatchObject({
      '1': { timeStart: 20, timeEnd: 30 },
      '2': { timeStart: 20, timeEnd: 20, duration: 0, linkStart: false },
      '3': { timeStart: 30, timeEnd: 40 },
    });

    // the deadline holds when the rundown is processed again, it does not follow the previous event
    const reprocessed = processRundown(testRundown, []);
    expect(reprocessed.entries['2']).toMatchObject({ timeStart: 20, timeEnd: 20 });
  });

  it('applies negative delays', () => {
    const testRundown = makeRundown({
      revision: 0,
      order: ['delay', '1', '2', '3', '4', '5'],
      entries: {
        delay: makeOntimeDelay({ id: 'delay', duration: -10 }),
        '1': makeOntimeEvent({ id: '1', timeStart: 0, timeEnd: 10, duration: 10 }),
        '2': makeOntimeEvent({ id: '2', timeStart: 10, timeEnd: 20, duration: 10, linkStart: true }),
        '3': makeOntimeGroup({ id: '3' }),
        '4': makeOntimeEvent({ id: '4', timeStart: 20, timeEnd: 30, duration: 10, linkStart: false }),
        '5': makeOntimeEvent({ id: '5', timeStart: 30, timeEnd: 40, duration: 10, linkStart: true }),
      },
    });

    rundownCache.init(testRundown, []);
    rundownMutation.applyDelay(testRundown, testRundown.entries['delay'] as OntimeDelay);

    expect(testRundown.entries).toMatchObject({
      '1': { id: '1', timeStart: dayInMs - 10, timeEnd: 0, duration: 10, revision: 2 },
      '2': { id: '2', timeStart: 0, timeEnd: 10, duration: 10, revision: 2, linkStart: true },
      '3': { id: '3' },
      '4': { id: '4', timeStart: 10, timeEnd: 20, duration: 10, revision: 2, linkStart: false },
      '5': { id: '5', timeStart: 20, timeEnd: 30, duration: 10, revision: 2, linkStart: true },
    });
  });

  it('a negative delay moves an event to before midnight, as it was announced', () => {
    const testRundown = makeRundown({
      order: ['delay', '1', '2'],
      entries: {
        delay: makeOntimeDelay({ id: 'delay', duration: -50 }),
        '1': makeOntimeEvent({ id: '1', timeStart: 0, timeEnd: 100, duration: 100 }),
        '2': makeOntimeEvent({ id: '2', timeStart: 100, timeEnd: 150, duration: 50, linkStart: true }),
      },
    });

    rundownCache.init(testRundown, []);
    rundownMutation.applyDelay(testRundown, testRundown.entries['delay'] as OntimeDelay);

    expect(testRundown.entries).toMatchObject({
      '1': {
        id: '1',
        type: SupportedEntry.Event,
        timeStart: dayInMs - 50,
        timeEnd: 50,
        duration: 100,
        revision: 2,
      } as OntimeEvent,
      '2': {
        id: '2',
        type: SupportedEntry.Event,
        timeStart: 50,
        timeEnd: 100,
        duration: 50,
        linkStart: true,
        revision: 2,
      },
    });
  });

  it('unlinks events to maintain gaps when applying positive delays', () => {
    const testRundown = makeRundown({
      order: ['1', 'delay', '2'],
      entries: {
        '1': makeOntimeEvent({ id: '1', timeStart: 0, timeEnd: 100, duration: 100, revision: 1 }),
        delay: makeOntimeDelay({ id: 'delay', duration: 50 }),
        '2': makeOntimeEvent({ id: '2', timeStart: 100, timeEnd: 150, duration: 50, revision: 1, linkStart: true }),
      },
    });

    rundownCache.init(testRundown, []);
    rundownMutation.applyDelay(testRundown, testRundown.entries['delay'] as OntimeDelay);

    expect(testRundown.entries).toMatchObject({
      '1': {
        id: '1',
        timeStart: 0,
        timeEnd: 100,
        duration: 100,
        revision: 1,
      },
      '2': {
        id: '2',
        timeStart: 150,
        timeEnd: 200,
        duration: 50,
        linkStart: false,
        revision: 2,
      },
    });
  });

  it('maintains links if there is no gap', () => {
    const testRundown = makeRundown({
      order: ['delay', '1', '2'],
      entries: {
        delay: makeOntimeDelay({ id: 'delay', duration: 50 }),
        '1': makeOntimeEvent({ id: '1', timeStart: 0, timeEnd: 100, duration: 100, revision: 1 }),
        '2': makeOntimeEvent({ id: '2', timeStart: 100, timeEnd: 150, duration: 50, revision: 1, linkStart: true }),
      },
    });

    rundownCache.init(testRundown, []);
    rundownMutation.applyDelay(testRundown, testRundown.entries['delay'] as OntimeDelay);

    expect(testRundown.entries).toMatchObject({
      '1': {
        id: '1',
        timeStart: 50,
        timeEnd: 150,
        duration: 100,
        revision: 2,
      },
      '2': {
        id: '2',
        timeStart: 150,
        timeEnd: 200,
        duration: 50,
        linkStart: true,
        revision: 2,
      },
    });
  });

  it('unlinks events to maintain gaps when applying negative delays', () => {
    const testRundown = makeRundown({
      order: ['1', 'delay', '2'],
      entries: {
        '1': makeOntimeEvent({ id: '1', timeStart: 0, timeEnd: 100, duration: 100, revision: 1 }),
        delay: makeOntimeDelay({ id: 'delay', duration: -50 }),
        '2': makeOntimeEvent({ id: '2', timeStart: 100, timeEnd: 150, duration: 50, revision: 1, linkStart: true }),
      },
    });

    rundownCache.init(testRundown, []);
    rundownMutation.applyDelay(testRundown, testRundown.entries['delay'] as OntimeDelay);

    expect(testRundown.entries).toMatchObject({
      '1': { id: '1', timeStart: 0, timeEnd: 100, duration: 100, revision: 1 },
      '2': {
        id: '2',
        timeStart: 50,
        timeEnd: 100,
        duration: 50,
        linkStart: false,
        revision: 2,
      },
    });
  });

  it('gaps reduce positive delay', () => {
    const testRundown = makeRundown({
      order: ['delay', '1', '2', '3', '4', '5'],
      entries: {
        delay: makeOntimeDelay({ id: 'delay', duration: 100 }),
        '1': makeOntimeEvent({ id: '1', timeStart: 0, timeEnd: 100, duration: 100 }),
        // gap 50
        '2': makeOntimeEvent({ id: '2', timeStart: 150, timeEnd: 200, duration: 50, gap: 50 }),
        // gap 0
        '3': makeOntimeEvent({ id: '3', timeStart: 200, timeEnd: 250, duration: 50, gap: 0 }),
        // gap 50
        '4': makeOntimeEvent({ id: '4', timeStart: 300, timeEnd: 350, duration: 50, gap: 50 }),
        // linked
        '5': makeOntimeEvent({ id: '5', timeStart: 350, timeEnd: 400, duration: 50, linkStart: true }),
      },
    });

    rundownCache.init(testRundown, []);
    rundownMutation.applyDelay(testRundown, testRundown.entries['delay'] as OntimeDelay);

    expect(testRundown.entries).toMatchObject({
      '1': { id: '1', timeStart: 0 + 100, timeEnd: 100 + 100, duration: 100, revision: 2 },
      // gap 50 (100 - 50)
      '2': { id: '2', timeStart: 150 + 50, timeEnd: 200 + 50, duration: 50, revision: 2 },
      // gap 50 (50 - 50)
      '3': { id: '3', timeStart: 200 + 50, timeEnd: 250 + 50, duration: 50, revision: 2, gap: 0 },
      // gap (delay is 0)
      '4': { id: '4', timeStart: 300, timeEnd: 350, duration: 50, revision: 1 },
      // linked
      '5': { id: '5', timeStart: 350, timeEnd: 400, duration: 50, revision: 1, linkStart: true },
    });
  });

  it('gaps reduce positive delay (2)', () => {
    const testRundown = makeRundown({
      order: ['delay', '1', '2'],
      entries: {
        delay: makeOntimeDelay({ id: 'delay', duration: 2 * MILLIS_PER_HOUR }),
        '1': makeOntimeEvent({
          id: '1',
          gap: 0,
          dayOffset: 0 as Day,
          timeStart: 46800000, // 13:00:00
          timeEnd: 50400000, // 14:00:00
          duration: MILLIS_PER_HOUR,
        }),
        // gap 1h
        '2': makeOntimeEvent({
          id: '2',
          gap: 1 * MILLIS_PER_HOUR,
          dayOffset: 0 as Day,
          timeStart: 54000000, // 15:00:00
          timeEnd: 57600000, // 16:00:00
          duration: MILLIS_PER_HOUR,
        }),
      },
    });

    rundownCache.init(testRundown, []);
    rundownMutation.applyDelay(testRundown, testRundown.entries['delay'] as OntimeDelay);

    expect(testRundown.entries).toMatchObject({
      '1': { id: '1', timeStart: 54000000 /* 16 */, revision: 2 },
      // gap 1h (2h - 1h)
      '2': { id: '2', timeStart: 57600000 /* 16 */, revision: 2 },
    });
  });

  it('removes empty delays without applying changes', () => {
    const testRundown = makeRundown({
      order: ['delay', '1'],
      entries: {
        delay: makeOntimeDelay({ id: 'delay', duration: 0 }),
        '1': makeOntimeEvent({ id: '1', timeStart: 0, timeEnd: 100, duration: 100 }),
      },
    });

    rundownCache.init(testRundown, []);
    rundownMutation.applyDelay(testRundown, testRundown.entries['delay'] as OntimeDelay);

    expect(testRundown.entries).toMatchObject({ '1': { id: '1', timeStart: 0, timeEnd: 100, duration: 100 } });
  });

  it('removes delays in last position without applying changes', () => {
    const testRundown = makeRundown({
      order: ['1', 'delay'],
      entries: {
        '1': makeOntimeEvent({ id: '1', timeStart: 0, timeEnd: 100, duration: 100 }),
        delay: makeOntimeDelay({ id: 'delay', duration: 100 }),
      },
    });

    rundownCache.init(testRundown, []);
    rundownMutation.applyDelay(testRundown, testRundown.entries['delay'] as OntimeDelay);

    expect(testRundown.entries).toMatchObject({ '1': { id: '1', timeStart: 0, timeEnd: 100, duration: 100 } });
  });

  it('unlinks events to across groups is it is the first event after the delay', () => {
    const testRundown = makeRundown({
      order: ['1', 'delay', 'group', '2'],
      entries: {
        '1': makeOntimeEvent({ id: '1', timeStart: 0, timeEnd: 100, duration: 100, revision: 1 }),
        delay: makeOntimeDelay({ id: 'delay', duration: 50 }),
        group: makeOntimeGroup({ id: 'group' }),
        '2': makeOntimeEvent({ id: '2', timeStart: 100, timeEnd: 150, duration: 50, revision: 1, linkStart: true }),
      },
    });

    rundownCache.init(testRundown, []);
    rundownMutation.applyDelay(testRundown, testRundown.entries['delay'] as OntimeDelay);

    expect(testRundown.entries).toMatchObject({
      '1': {
        id: '1',
        timeStart: 0,
        timeEnd: 100,
        duration: 100,
        revision: 1,
      },
      group: { id: 'group' },
      '2': {
        id: '2',
        timeStart: 150,
        timeEnd: 200,
        duration: 50,
        linkStart: false,
        revision: 2,
      },
    });
  });

  it('applies a delay from inside a group', () => {
    const testRundown = makeRundown({
      order: ['1', 'group', '2', '3'],
      entries: {
        '1': makeOntimeEvent({ id: '1', timeStart: 0, timeEnd: 100, duration: 100 }),
        group: makeOntimeGroup({ id: 'group', entries: ['delay'] }),
        delay: makeOntimeDelay({ id: 'delay', duration: 100, parent: 'group' }),
        '2': makeOntimeEvent({ id: '2', timeStart: 100, timeEnd: 200, duration: 100, linkStart: true }),
        '3': makeOntimeEvent({ id: '3', timeStart: 200, timeEnd: 300, duration: 100, linkStart: true }),
      },
    });

    rundownCache.init(testRundown, []);
    rundownMutation.applyDelay(testRundown, testRundown.entries['delay'] as OntimeDelay);

    expect(testRundown.entries).toMatchObject({
      '1': {
        id: '1',
        timeStart: 0,
        timeEnd: 100,
        duration: 100,
        revision: 1,
      },
      '2': {
        id: '2',
        timeStart: 200,
        timeEnd: 300,
        duration: 100,
        linkStart: false,
        revision: 2,
      },
      '3': {
        id: '3',
        timeStart: 300,
        timeEnd: 400,
        duration: 100,
        linkStart: true,
        revision: 2,
      },
    });
  });

  it('applies a delay from across nested orders', () => {
    const testRundown = makeRundown({
      order: ['1', 'delay', 'group', '2', '3'],
      entries: {
        '1': makeOntimeEvent({ id: '1', timeStart: 0, timeEnd: 100, duration: 100 }),
        delay: makeOntimeDelay({ id: 'delay', duration: 100 }),
        group: makeOntimeGroup({ id: 'group', entries: ['group-1'] }),
        'group-1': makeOntimeEvent({
          id: 'group-1',
          timeStart: 100,
          timeEnd: 200,
          duration: 100,
          linkStart: true,
          parent: 'group',
        }),
        '2': makeOntimeEvent({ id: '2', timeStart: 200, timeEnd: 300, duration: 100, linkStart: true }),
        '3': makeOntimeEvent({ id: '3', timeStart: 300, timeEnd: 400, duration: 100, linkStart: true }),
      },
    });

    rundownCache.init(testRundown, []);
    rundownMutation.applyDelay(testRundown, testRundown.entries['delay'] as OntimeDelay);

    expect(testRundown.entries).toMatchObject({
      '1': {
        timeStart: 0,
        timeEnd: 100,
        duration: 100,
        revision: 1,
      },
      'group-1': {
        timeStart: 200,
        timeEnd: 300,
        duration: 100,
        linkStart: false,
        revision: 2,
      },
      '2': {
        timeStart: 300,
        timeEnd: 400,
        duration: 100,
        linkStart: true,
        revision: 2,
      },
      '3': {
        timeStart: 400,
        timeEnd: 500,
        duration: 100,
        linkStart: true,
        revision: 2,
      },
    });
  });

  it('uses the passed rundown own order, not the loaded rundown metadata', () => {
    // The loaded rundown has completely different events
    const loadedRundown = makeRundown({
      order: ['loaded-delay', 'loaded-ev'],
      entries: {
        'loaded-delay': makeOntimeDelay({ id: 'loaded-delay', duration: 9999 }),
        'loaded-ev': makeOntimeEvent({ id: 'loaded-ev', timeStart: 0, timeEnd: 100, duration: 100 }),
      },
    });
    rundownCache.init(loadedRundown, []);

    // Background rundown is independent of the loaded one
    const bgRundown = makeRundown({
      order: ['bg-delay', 'bg-ev'],
      entries: {
        'bg-delay': makeOntimeDelay({ id: 'bg-delay', duration: 500 }),
        'bg-ev': makeOntimeEvent({ id: 'bg-ev', timeStart: 0, timeEnd: 200, duration: 200 }),
      },
    });

    rundownMutation.applyDelay(bgRundown, bgRundown.entries['bg-delay'] as OntimeDelay);

    // bg-ev must be shifted by its own delay (500), not influenced by the loaded rundown
    expect((bgRundown.entries['bg-ev'] as OntimeEvent).timeStart).toBe(500);
    // loaded-ev must be untouched
    expect((loadedRundown.entries['loaded-ev'] as OntimeEvent).timeStart).toBe(0);
  });
});

describe('rundownMutation.swap()', () => {
  it('should correctly swap data between events', () => {
    const testRundown = makeRundown({
      order: ['1', '2', '3'],
      entries: {
        '1': makeOntimeEvent({ id: '1', cue: 'data1', timeStart: 1 }),
        '2': makeOntimeEvent({ id: '2', cue: 'data2', timeStart: 2 }),
        '3': makeOntimeEvent({ id: '3', cue: 'data3', timeStart: 3 }),
      },
    });

    rundownMutation.swap(testRundown, testRundown.entries['1'] as OntimeEvent, testRundown.entries['2'] as OntimeEvent);

    expect((testRundown.entries['1'] as OntimeEvent).id).toBe('1');
    expect((testRundown.entries['1'] as OntimeEvent).cue).toBe('data2');
    expect((testRundown.entries['1'] as OntimeEvent).timeStart).toBe(1);
    // the swapped entries changed, their revision has to say so
    expect((testRundown.entries['1'] as OntimeEvent).revision).toBe(2);

    expect((testRundown.entries['2'] as OntimeEvent).id).toBe('2');
    expect((testRundown.entries['2'] as OntimeEvent).cue).toBe('data1');
    expect((testRundown.entries['2'] as OntimeEvent).timeStart).toBe(2);
    expect((testRundown.entries['2'] as OntimeEvent).revision).toBe(2);

    expect((testRundown.entries['3'] as OntimeEvent).id).toBe('3');
    expect((testRundown.entries['3'] as OntimeEvent).cue).toBe('data3');
    expect((testRundown.entries['3'] as OntimeEvent).timeStart).toBe(3);
    // untouched, so it keeps its revision
    expect((testRundown.entries['3'] as OntimeEvent).revision).toBe(1);
  });
});

describe('rundownMutation.clone()', () => {
  it('clones at the top level of the rundown', () => {
    const testRundown = makeRundown({
      order: ['1'],
      entries: {
        '1': makeOntimeEvent({ id: '1', cue: 'data1', parent: null }),
      },
    });

    const newEntry = rundownMutation.clone(testRundown, testRundown.entries['1']);

    expect(testRundown.order).toStrictEqual(['1', newEntry.id]);
    expect(testRundown.entries[newEntry.id]).toMatchObject({
      type: SupportedEntry.Event,
      cue: 'data1',
      parent: null,
      revision: 0,
    });
  });

  it('clones an event inside a group', () => {
    const testRundown = makeRundown({
      order: ['1'],
      entries: {
        '1': makeOntimeGroup({ id: '1', entries: ['1a'] }),
        '1a': makeOntimeEvent({ id: '1a', cue: 'nested', parent: '1' }),
      },
    });

    const newEntry = rundownMutation.clone(testRundown, testRundown.entries['1a']);

    expect(testRundown.order).toStrictEqual(['1']);
    expect(testRundown.entries['1']).toMatchObject({ entries: ['1a', newEntry.id] });
    expect(testRundown.entries[newEntry.id]).toMatchObject({
      type: SupportedEntry.Event,
      parent: '1',
      cue: 'nested',
    });
  });

  it('clones a group and its nested elements', () => {
    const testRundown = makeRundown({
      order: ['1'],
      entries: {
        '1': makeOntimeGroup({ id: '1', title: 'top', entries: ['1a'] }),
        '1a': makeOntimeEvent({ id: '1a', cue: 'nested', parent: '1' }),
      },
    });

    const newEntry = rundownMutation.clone(testRundown, testRundown.entries['1']);

    expect(testRundown.order).toStrictEqual(['1', newEntry.id]);
    expect(testRundown.entries[newEntry.id]).toMatchObject({
      type: SupportedEntry.Group,
      entries: [expect.any(String)],
    });
    expect((testRundown.entries[newEntry.id] as OntimeGroup).entries[0]).not.toBe('1a');
  });

  it('clones an event from another rundown on top, outside any group', () => {
    const source = makeRundown({
      order: ['group'],
      entries: {
        group: makeOntimeGroup({ id: 'group', entries: ['event'] }),
        event: makeOntimeEvent({ id: 'event', cue: 'copied', parent: 'group' }),
      },
    });
    // the target has a group with the same id as the group the event came from
    const target = makeRundown({
      order: ['first', 'group'],
      entries: {
        first: makeOntimeEvent({ id: 'first', parent: null }),
        group: makeOntimeGroup({ id: 'group', entries: [] }),
      },
    });

    const newEntry = rundownMutation.clone(target, source.entries.event, { before: true }, source);

    expect(target.order).toStrictEqual([newEntry.id, 'first', 'group']);
    expect(target.entries[newEntry.id]).toMatchObject({ cue: 'copied', parent: null });
    expect(target.entries.group).toMatchObject({ entries: [] });
  });

  it('clones a group from another rundown with its nested entries', () => {
    const source = makeRundown({
      order: ['group'],
      entries: {
        group: makeOntimeGroup({ id: 'group', title: 'copied', entries: ['nested'] }),
        nested: makeOntimeEvent({ id: 'nested', cue: 'inside', parent: 'group' }),
      },
    });
    const target = makeRundown({
      order: ['first'],
      entries: { first: makeOntimeEvent({ id: 'first', parent: null }) },
    });

    const newGroup = rundownMutation.clone(target, source.entries.group, { after: 'first' }, source) as OntimeGroup;

    expect(target.order).toStrictEqual(['first', newGroup.id]);
    expect(target.entries[newGroup.id]).toMatchObject({ title: 'copied' });
    const nestedId = (target.entries[newGroup.id] as OntimeGroup).entries[0];
    expect(target.entries[nestedId]).toMatchObject({ cue: 'inside', parent: newGroup.id });
    expect(source.entries.group).toMatchObject({ entries: ['nested'] });
  });

  it('keeps the ids of entries from another rundown, unless they are taken', () => {
    const source = makeRundown({
      order: ['group'],
      entries: {
        group: makeOntimeGroup({ id: 'group', entries: ['nested', 'taken'] }),
        nested: makeOntimeEvent({ id: 'nested', parent: 'group' }),
        taken: makeOntimeEvent({ id: 'taken', cue: 'copied', parent: 'group' }),
      },
    });
    const target = makeRundown({
      order: ['taken'],
      entries: { taken: makeOntimeEvent({ id: 'taken', cue: 'original', parent: null }) },
    });

    rundownMutation.clone(target, source.entries.group, { after: 'taken' }, source);
    const again = rundownMutation.clone(target, source.entries.nested, { after: 'taken' }, source);

    expect(target.entries.group).toMatchObject({ entries: ['nested', expect.not.stringMatching(/^taken$/)] });
    expect(target.entries.taken).toMatchObject({ cue: 'original' });
    expect(target.order).toStrictEqual(['taken', again.id, 'group']);
    expect(again.id).not.toBe('nested');
  });

  it('clones an entry from a group inside another group', () => {
    const testRundown = makeRundown({
      order: ['group1', 'group2'],
      entries: {
        group1: makeOntimeGroup({ id: 'group1', entries: ['event1'] }),
        group2: makeOntimeGroup({ id: 'group2', entries: ['event2'] }),
        event1: makeOntimeEvent({ id: 'event1', cue: 'nested-event', parent: 'group1' }),
        event2: makeOntimeEvent({ id: 'event2', cue: 'nested-event', parent: 'group2' }),
      },
    });

    const newEntry = rundownMutation.clone(testRundown, testRundown.entries['event2'], {
      after: 'event1',
    }) as OntimeEvent;

    // new event is added to group
    expect(testRundown.entries['group1']).toMatchObject({
      entries: ['event1', newEntry.id],
    });

    // new references the parent group
    expect(newEntry.parent).toBe('group1');

    // the flat rundown remains unchanged
    expect(testRundown.order).toStrictEqual(['group1', 'group2']);
  });

  it('clones an event and inserts it before another event', () => {
    const testRundown = makeRundown({
      order: ['1', '2'],
      entries: {
        '1': makeOntimeEvent({ id: '1', cue: 'event1', parent: null }),
        '2': makeOntimeEvent({ id: '2', cue: 'event2', parent: null }),
      },
    });

    const newEntry = rundownMutation.clone(testRundown, testRundown.entries['1'], { before: '2' });

    // Verify the rundown order is updated correctly
    expect(testRundown.order).toStrictEqual(['1', newEntry.id, '2']);

    // Verify the cloned entry is added to the rundown
    expect(testRundown.entries[newEntry.id]).toMatchObject({
      type: SupportedEntry.Event,
      cue: 'event1',
      parent: null,
    });
  });

  it('clones an event and appends it with after true', () => {
    const testRundown = makeRundown({
      order: ['1', '2'],
      entries: {
        '1': makeOntimeEvent({ id: '1', cue: 'event1', parent: null }),
        '2': makeOntimeEvent({ id: '2', cue: 'event2', parent: null }),
      },
    });

    const newEntry = rundownMutation.clone(testRundown, testRundown.entries['1'], { after: true });

    expect(testRundown.order).toStrictEqual(['1', '2', newEntry.id]);
  });

  it('clones an event and prepends it with before true', () => {
    const testRundown = makeRundown({
      order: ['1', '2'],
      entries: {
        '1': makeOntimeEvent({ id: '1', cue: 'event1', parent: null }),
        '2': makeOntimeEvent({ id: '2', cue: 'event2', parent: null }),
      },
    });

    const newEntry = rundownMutation.clone(testRundown, testRundown.entries['2'], { before: true });

    expect(testRundown.order).toStrictEqual([newEntry.id, '1', '2']);
  });

  it('clones a group and appends it with after true', () => {
    const testRundown = makeRundown({
      order: ['1', '2'],
      entries: {
        '1': makeOntimeGroup({ id: '1', title: 'top', entries: ['1a'] }),
        '1a': makeOntimeEvent({ id: '1a', cue: 'nested', parent: '1' }),
        '2': makeOntimeEvent({ id: '2', cue: 'event2', parent: null }),
      },
    });

    const newEntry = rundownMutation.clone(testRundown, testRundown.entries['1'], { after: true });

    expect(testRundown.order).toStrictEqual(['1', '2', newEntry.id]);
  });
});

describe('rundownMutation.group()', () => {
  it('groups a list of existing events into a new group entry', () => {
    const rundown = makeRundown({
      order: ['1', '2', '3'],
      entries: {
        '1': makeOntimeEvent({ id: '1', parent: null }),
        '2': makeOntimeEvent({ id: '2', parent: null }),
        '3': makeOntimeEvent({ id: '3', parent: null }),
      },
    });

    rundownMutation.group(rundown, ['1', '2']);

    const groupId = rundown.order[0];
    expect(groupId).toStrictEqual(expect.any(String));
    expect(rundown.order).toStrictEqual([expect.any(String), '3']);
    expect(rundown.entries).toMatchObject({
      [groupId]: {
        type: SupportedEntry.Group,
        entries: ['1', '2'],
      },
      '1': { id: '1', type: SupportedEntry.Event, parent: groupId },
      '2': { id: '2', type: SupportedEntry.Event, parent: groupId },
      '3': { id: '3', type: SupportedEntry.Event, parent: null },
    });
  });

  it('BUG: creates a group in between groups', () => {
    const rundown = makeRundown({
      order: ['group-1', '1', '2', '3', '4', 'group-2'],
      entries: {
        'group-1': makeOntimeGroup({ id: 'group-1', entries: ['1a', '1b'] }),
        'group-2': makeOntimeGroup({ id: 'group-2', entries: ['2a', '2b'] }),
        '1': makeOntimeEvent({ id: '1', parent: null }),
        '2': makeOntimeEvent({ id: '2', parent: null }),
        '3': makeOntimeEvent({ id: '3', parent: null }),
        '4': makeOntimeEvent({ id: '4', parent: null }),
        '1a': makeOntimeEvent({ id: '1a', parent: 'group-1' }),
        '1b': makeOntimeEvent({ id: '1b', parent: 'group-1' }),
        '2a': makeOntimeEvent({ id: '2a', parent: 'group-2' }),
        '2b': makeOntimeEvent({ id: '2b', parent: 'group-2' }),
      },
    });

    rundownMutation.group(rundown, ['2', '3']);

    const groupId = rundown.order[2];
    expect(groupId).toStrictEqual(expect.any(String));
    expect(rundown.order).toStrictEqual(['group-1', '1', expect.any(String), '4', 'group-2']);
    expect(rundown.entries).toMatchObject({
      [groupId]: {
        type: SupportedEntry.Group,
        entries: ['2', '3'],
      },
      '2': { id: '2', type: SupportedEntry.Event, parent: groupId },
      '3': { id: '3', type: SupportedEntry.Event, parent: groupId },
    });
  });
});

describe('rundownMutation.ungroup()', () => {
  it('should correctly dissolve a group into its events', () => {
    const testRundown = makeRundown({
      order: ['1', '2'],
      entries: {
        '1': makeOntimeEvent({ id: '1', cue: 'data1', parent: null }),
        '2': makeOntimeGroup({ id: '2', entries: ['21', '22'] }),
        '21': makeOntimeEvent({ id: '21', cue: 'data21', parent: '2' }),
        '22': makeOntimeEvent({ id: '22', cue: 'data22', parent: '2' }),
      },
    });

    rundownMutation.ungroup(testRundown, testRundown.entries['2'] as OntimeGroup);

    expect(testRundown.order).toStrictEqual(['1', '21', '22']);
    expect(testRundown.entries['2']).toBeUndefined();
    expect(testRundown.entries).toMatchObject({
      '1': { id: '1', type: SupportedEntry.Event, cue: 'data1', parent: null },
      '21': { id: '21', type: SupportedEntry.Event, cue: 'data21', parent: null },
      '22': { id: '22', type: SupportedEntry.Event, cue: 'data22', parent: null },
    });
  });
});

describe('customFieldMutation.add()', () => {
  it('adds a custom field given object', () => {
    const customFields = [makeCustomField({ label: 'one' })];

    customFieldMutation.add(customFields, makeCustomField({ label: 'two' }));

    expect(customFields).toMatchObject([
      { key: 'one', label: 'one' },
      { key: 'two', label: 'two' },
    ]);
  });
});

describe('customFieldMutation.edit()', () => {
  it('changes properties of an existing custom field', () => {
    const customFields = [makeCustomField({ label: 'one', colour: 'blue' })];

    customFieldMutation.edit(customFields, 'one', { colour: 'red' });

    expect(customFields).toMatchObject([{ key: 'one', label: 'one', colour: 'red' }]);
  });

  it('changing the label makes a new key in the same position', () => {
    const customFields = [
      makeCustomField({ label: 'one', colour: 'blue' }),
      makeCustomField({ label: 'other', colour: 'green' }),
    ];

    const { oldKey, newKey } = customFieldMutation.edit(customFields, 'one', { label: 'two', colour: 'red' });

    expect(oldKey).toBe('one');
    expect(newKey).toBe('two');
    expect(customFields).toMatchObject([
      { key: 'two', label: 'two', colour: 'red' },
      { key: 'other', label: 'other', colour: 'green' },
    ]);
  });
});

describe('customFieldMutation.remove()', () => {
  it('deletes a custom field from the list', () => {
    const customFields = [makeCustomField({ label: 'one' }), makeCustomField({ label: 'two' })];

    customFieldMutation.remove(customFields, 'one');

    expect(customFields.map((field) => field.key)).toEqual(['two']);
  });
});

describe('customFieldMutation.renameUsages()', () => {
  it('renames all custom field entries in a given rundown', () => {
    const rundown = makeRundown({
      order: ['1', '2', '3'],
      entries: {
        '1': makeOntimeEvent({ id: '1', custom: { one: 'value1' } }),
        '2': makeOntimeEvent({ id: '2', custom: { one: 'value2' } }),
        '3': makeOntimeEvent({ id: '3', custom: { two: 'value3' } }),
      },
    });

    customFieldMutation.renameUsages(rundown, 'one', 'new-one');
    expect(rundown.entries).toMatchObject({
      '1': { id: '1', custom: { 'new-one': 'value1' } },
      '2': { id: '2', custom: { 'new-one': 'value2' } },
      '3': { id: '3', custom: { two: 'value3' } },
    });
  });

  it('renames usages inside groups and milestones', () => {
    const rundown = makeRundown({
      order: ['group', 'm1'],
      entries: {
        group: makeOntimeGroup({ id: 'group', entries: ['e1'] }),
        e1: makeOntimeEvent({ id: 'e1', parent: 'group', custom: { one: 'v' } }),
        m1: makeOntimeMilestone({ id: 'm1', custom: { two: 'keep' } }),
      },
    });
    customFieldMutation.renameUsages(rundown, 'one', 'new-one');
    expect((rundown.entries['e1'] as OntimeEvent).custom).toMatchObject({ 'new-one': 'v' });
    expect((rundown.entries['m1'] as OntimeMilestone).custom).toMatchObject({ two: 'keep' });
  });
});

describe('customFieldMutation.removeUsages()', () => {
  it('deletes all custom field entries in a given rundown', () => {
    const rundown = makeRundown({
      order: ['1', '2', '3'],
      entries: {
        '1': makeOntimeEvent({ id: '1', custom: { one: 'value1' } }),
        '2': makeOntimeEvent({ id: '2', custom: { one: 'value2' } }),
        '3': makeOntimeEvent({ id: '3', custom: { two: 'value3' } }),
      },
    });

    customFieldMutation.removeUsages(rundown, 'one');
    expect((rundown.entries['1'] as OntimeEvent).custom).not.toHaveProperty('one');
    expect((rundown.entries['2'] as OntimeEvent).custom).not.toHaveProperty('one');
  });
});
