import { CustomFields, OntimeEvent, OntimeGroup, Rundown, SupportedEntry, TimerLifeCycle } from 'ontime-types';

import { makeNewRundown } from '../../../models/dataModel.js';
import { makeOntimeEvent, makeOntimeGroup, makeOntimeMilestone } from '../__mocks__/rundown.mocks.js';
import { parseRundown, parseRundowns, repairRundown } from '../rundown.parser.js';

describe('parseRundowns()', () => {
  it('returns a default project rundown if nothing is given', () => {
    const errorEmitter = vi.fn();
    const defaultRundown = makeNewRundown();
    const result = parseRundowns({}, [], errorEmitter);
    const rundownIds = Object.keys(result);

    expect(rundownIds).toHaveLength(1);
    expect(result[rundownIds[0]]).toMatchObject({
      id: rundownIds[0],
      title: defaultRundown.title,
      order: expect.any(Array),
      entries: expect.any(Object),
    });

    // one for not having custom fields
    // one for not having a rundown
    expect(errorEmitter).toHaveBeenCalledTimes(1);
  });

  it('ensures the rundown IDs are consistent', () => {
    const errorEmitter = vi.fn();
    const defaultRundown = makeNewRundown();
    const r1 = { ...defaultRundown, id: '1' };
    const r2 = { ...defaultRundown, id: '2' };
    const result = parseRundowns(
      {
        rundowns: {
          '1': r1,
          '3': r2,
        },
      },
      [],
      errorEmitter,
    );
    expect(result).toMatchObject({
      '1': r1,
      '2': r2,
    });
    expect(errorEmitter).toHaveBeenCalledTimes(0);
  });
});

describe('parseRundown()', () => {
  it('parses data, skipping invalid results', () => {
    const errorEmitter = vi.fn();
    const rundown = {
      id: '',
      title: '',
      order: ['1', '2', '3', '4'],
      flatOrder: ['1', '2', '3', '4'],
      entries: {
        '1': { id: '1', type: SupportedEntry.Event, title: 'test', skip: false } as OntimeEvent, // OK
        '2': { id: '1', type: SupportedEntry.Group, title: 'test 2' } as OntimeGroup, // duplicate ID
        '3': {} as OntimeEvent, // no data
        '4': { id: '4', title: 'test 2', skip: false } as OntimeEvent, // no type
      },
      revision: 1,
    } as Rundown;

    const parsedRundown = parseRundown(rundown, [], errorEmitter);
    expect(parsedRundown.id).not.toBe('');
    expect(parsedRundown.id).toBeTypeOf('string');
    expect(parsedRundown.order.length).toEqual(1);
    expect(parsedRundown.order).toEqual(['1']);
    expect(parsedRundown.entries).toMatchObject({
      '1': {
        id: '1',
        type: SupportedEntry.Event,
        title: 'test',
        skip: false,
      },
    });
    expect(errorEmitter).toHaveBeenCalled();
  });

  it.each(['-', '', 'a'.repeat(65)])('preserves existing title %j without reporting a project error', (title) => {
    const errorEmitter = vi.fn();
    const rundown = { ...makeNewRundown(), title } as Rundown;

    expect(parseRundown(rundown, [], errorEmitter).title).toBe(title);
    expect(errorEmitter).not.toHaveBeenCalled();
  });

  it('stringifies necessary values', () => {
    const rundown = {
      id: '',
      title: '',
      order: ['1', '2'],
      flatOrder: ['1', '2'],
      entries: {
        // @ts-expect-error -- testing external data which could be incorrect
        '1': { id: '1', type: SupportedEntry.Event, cue: 101 } as OntimeEvent,
        // @ts-expect-error -- testing external data which could be incorrect
        '2': { id: '2', type: SupportedEntry.Event, cue: 101.1 } as OntimeEvent,
      },
      revision: 1,
    } as Rundown;

    expect(parseRundown(rundown, [])).toMatchObject({
      entries: {
        '1': {
          cue: '101',
        },
        '2': {
          cue: '101.1',
        },
      },
    });
  });

  it('detects duplicate Ids', () => {
    const rundown = {
      id: '',
      title: '',
      order: ['1', '1'],
      flatOrder: ['1', '1'],
      entries: {
        '1': { id: '1', type: SupportedEntry.Event } as OntimeEvent,
        '2': { id: '2', type: SupportedEntry.Event } as OntimeEvent,
      },
      revision: 1,
    } as Rundown;

    const parsedRundown = parseRundown(rundown, []);
    expect(parsedRundown.order.length).toEqual(1);
    expect(Object.keys(parsedRundown.entries).length).toEqual(1);
  });

  it('completes partial datasets', () => {
    const rundown = {
      id: 'test',
      title: '',
      order: ['1', '2'],
      flatOrder: ['1', '2'],
      entries: {
        '1': { id: '1', type: SupportedEntry.Event } as OntimeEvent,
        '2': { id: '2', type: SupportedEntry.Event } as OntimeEvent,
      },
      revision: 1,
    } as Rundown;

    const parsedRundown = parseRundown(rundown, []);
    expect(parsedRundown.order.length).toEqual(2);
    expect(parsedRundown.entries).toMatchObject({
      '1': {
        title: '',
        cue: '1',
        custom: {},
      },
      '2': {
        title: '',
        cue: '2',
        custom: {},
      },
    });
  });

  it('handles empty events', () => {
    const rundown = {
      id: 'test',
      title: '',
      order: ['1', '2', '3', '4'],
      flatOrder: ['1', '2', '3', '4'],
      entries: {
        '1': { id: '1', type: SupportedEntry.Event } as OntimeEvent,
        '2': { id: '2', type: SupportedEntry.Event } as OntimeEvent,
        'not-mentioned': {} as OntimeEvent,
      },
      revision: 1,
    } as Rundown;

    const parsedRundown = parseRundown(rundown, []);
    expect(parsedRundown.order.length).toEqual(2);
    expect(Object.keys(parsedRundown.entries).length).toEqual(2);
  });

  it('handles empty events', () => {
    const rundown = {
      id: 'test',
      title: '',
      order: ['1', '2', '3', '4'],
      flatOrder: ['1', '2', '3', '4'],
      entries: {
        '1': { id: '1', type: SupportedEntry.Event } as OntimeEvent,
        '2': { id: '2', type: SupportedEntry.Event } as OntimeEvent,
        'not-mentioned': {} as OntimeEvent,
      },
      revision: 1,
    } as Rundown;

    const parsedRundown = parseRundown(rundown, []);
    expect(parsedRundown.order.length).toEqual(2);
    expect(Object.keys(parsedRundown.entries).length).toEqual(2);
  });

  it('parses customFields', () => {
    const rundown = {
      id: 'test',
      title: '',
      order: ['1', '2'],
      flatOrder: ['1', '2'],
      entries: {
        '1': makeOntimeEvent({ id: '1', custom: { lighting: 'on' } }),
        '2': makeOntimeEvent({ id: '2', custom: { sound: 'loud' } }),
      },
      revision: 1,
    } as Rundown;

    const customFields: CustomFields = [
      { key: 'lighting', type: 'text', colour: 'red', label: 'lighting' },
      { key: 'sound', type: 'text', colour: 'red', label: 'sound' },
    ];

    const parsedRundown = parseRundown(rundown, customFields);
    expect((parsedRundown.entries['1'] as OntimeEvent).custom).toStrictEqual({ lighting: 'on' });
    expect((parsedRundown.entries['2'] as OntimeEvent).custom).toStrictEqual({ sound: 'loud' });
  });

  it('removes empty custom fields', () => {
    const rundown = {
      id: 'test',
      title: '',
      order: ['1', '2'],
      flatOrder: ['1', '2', '21'],
      entries: {
        '1': makeOntimeEvent({ id: '1', custom: { lighting: 'yes' } }),
        '2': makeOntimeGroup({ id: '2', entries: ['21'], custom: { lighting: '' } }),
        '21': makeOntimeEvent({ id: '21', custom: { lighting: '' } }),
      },
      revision: 1,
    } as Rundown;

    const customFields: CustomFields = [{ key: 'lighting', type: 'text', colour: 'red', label: 'lighting' }];

    const parsedRundown = parseRundown(rundown, customFields);
    expect((parsedRundown.entries['1'] as OntimeEvent).custom).toStrictEqual({ lighting: 'yes' });
    expect((parsedRundown.entries['2'] as OntimeGroup).custom).not.toHaveProperty('lighting');
    expect((parsedRundown.entries['21'] as OntimeEvent).custom).not.toHaveProperty('lighting');
  });

  it('parses data in groups', () => {
    const rundown = {
      id: 'test',
      title: '',
      order: ['group'],
      flatOrder: ['group'],
      isNextDay: false,
      entries: {
        group: makeOntimeGroup({
          id: 'group',
          title: 'group-title',
          note: 'group-note',
          colour: 'red',
          entries: ['1', '2', '3'],
        }),
        '1': makeOntimeEvent({ id: '1', parent: 'group' }),
        '2': makeOntimeMilestone({ id: '2', parent: 'group' }),
      },
      revision: 1,
    } as Rundown;

    const parsedRundown = parseRundown(rundown, []);
    expect(parsedRundown.order).toStrictEqual(['group']);
    expect(parsedRundown.flatOrder).toStrictEqual(['group', '1', '2']);
    expect(parsedRundown.entries).toMatchObject({
      group: { id: 'group', type: SupportedEntry.Group, entries: ['1', '2'] },
      '1': { id: '1', type: SupportedEntry.Event },
      '2': { id: '2', type: SupportedEntry.Milestone },
    });
  });

  it('parses events nested in groups', () => {
    const rundown = {
      id: 'test',
      title: '',
      order: ['group'],
      flatOrder: ['group'],
      entries: {
        group: makeOntimeGroup({ id: 'group', entries: ['1', '2'] }),
        '1': makeOntimeEvent({ id: '1' }),
        '2': makeOntimeEvent({ id: '2' }),
      },
      revision: 1,
    } as Rundown;

    const parsedRundown = parseRundown(rundown, []);
    expect(parsedRundown.order.length).toEqual(1);
    expect(parsedRundown.entries.group).toMatchObject({ entries: ['1', '2'] });
    expect(Object.keys(parsedRundown.entries).length).toEqual(3);
  });

  it('keeps each entry in one place only', () => {
    const rundown = {
      id: 'test',
      title: '',
      order: ['1', 'group', '2', 'other'],
      flatOrder: [],
      entries: {
        group: makeOntimeGroup({ id: 'group', entries: ['1', '2', '3'] }),
        other: makeOntimeGroup({ id: 'other', entries: ['3', 'group'] }),
        '1': makeOntimeEvent({ id: '1', parent: 'group' }),
        '2': makeOntimeEvent({ id: '2', parent: 'other' }),
        '3': makeOntimeEvent({ id: '3' }),
      },
      revision: 1,
    } as Rundown;

    const parsedRundown = parseRundown(rundown, []);
    expect(parsedRundown.order).toStrictEqual(['1', 'group', 'other']);
    expect(parsedRundown.flatOrder).toStrictEqual(['1', 'group', '2', '3', 'other']);
    expect(parsedRundown.entries).toMatchObject({
      '1': { parent: null },
      group: { entries: ['2', '3'] },
      '2': { parent: 'group' },
      '3': { parent: 'group' },
      other: { entries: [] },
    });
  });

  it('keeps the revision each entry was stored with', () => {
    const rundown = {
      id: 'rundown',
      title: '',
      order: ['group', 'event'],
      entries: {
        group: { id: 'group', type: SupportedEntry.Group, entries: ['nested', 'milestone'], revision: 3 },
        nested: { id: 'nested', type: SupportedEntry.Event, title: 'nested', revision: 4 },
        milestone: { id: 'milestone', type: SupportedEntry.Milestone, revision: 5 },
        event: { id: 'event', type: SupportedEntry.Event, title: 'top', revision: -1 },
      },
      revision: 1,
    } as unknown as Rundown;

    const { entries } = parseRundown(rundown, []);

    expect(entries).toMatchObject({
      group: { revision: 3 },
      nested: { revision: 4 },
      milestone: { revision: 5 },
      // an invalid revision starts from 0
      event: { revision: 0 },
    });
  });

  it('emits each repair with its entry id', () => {
    const errorEmitter = vi.fn();
    const rundown = {
      id: 'test',
      title: '',
      order: ['missing', '1', '1'],
      flatOrder: [],
      entries: {
        '1': makeOntimeEvent({ id: '1' }),
      },
      revision: 1,
    } as Rundown;

    parseRundown(rundown, [], errorEmitter);
    expect(errorEmitter.mock.calls).toStrictEqual([
      ['Could not find referenced event, skipping: missing'],
      ['ID collision on event import, skipping: 1'],
    ]);
  });
});

describe('repairRundown()', () => {
  it('drops entries which are in no list', () => {
    const rundown = {
      id: 'test',
      title: '',
      order: ['1'],
      flatOrder: [],
      entries: {
        '1': makeOntimeEvent({ id: '1' }),
        orphan: makeOntimeEvent({ id: 'orphan' }),
      },
      revision: 1,
    } as Rundown;

    const { rundown: repaired, repairs } = repairRundown(rundown, []);
    expect(Object.keys(repaired.entries)).toStrictEqual(['1']);
    expect(repairs).toStrictEqual([
      { entryId: 'orphan', message: 'Entry is not reachable from the rundown order, skipping' },
    ]);
  });

  it('drops group references to entries which were not parsed', () => {
    const rundown = {
      id: 'test',
      title: '',
      order: ['group'],
      flatOrder: [],
      entries: {
        group: makeOntimeGroup({ id: 'group', entries: ['1', 'nested', 'missing', 'unknown'] }),
        '1': makeOntimeEvent({ id: '1' }),
        nested: makeOntimeGroup({ id: 'nested', entries: ['2'] }),
        '2': makeOntimeEvent({ id: '2', parent: 'nested' }),
        unknown: { id: 'unknown', type: 'unknown' },
      },
      revision: 1,
    } as Rundown;

    const { rundown: repaired, repairs } = repairRundown(rundown, []);
    expect(repaired.flatOrder).toStrictEqual(['group', '1']);
    expect(repaired.entries.group).toMatchObject({ entries: ['1'] });
    expect(Object.keys(repaired.entries)).toStrictEqual(['1', 'group']);
    expect(repairs).toStrictEqual([
      { entryId: 'nested', message: 'Groups cannot be nested, removing from group group' },
      { entryId: 'missing', message: 'Could not find referenced event in group group, skipping' },
      { entryId: 'unknown', message: 'Unknown event type in group group, skipping' },
      // only the nested group listed it
      { entryId: '2', message: 'Entry is not reachable from the rundown order, skipping' },
    ]);
  });

  it('keeps a group nested in another group where the order lists it', () => {
    const rundown = {
      id: 'test',
      title: '',
      order: ['group', 'nested'],
      flatOrder: [],
      entries: {
        group: makeOntimeGroup({ id: 'group', entries: ['nested'] }),
        nested: makeOntimeGroup({ id: 'nested', entries: ['1'] }),
        '1': makeOntimeEvent({ id: '1', parent: 'nested' }),
      },
      revision: 1,
    } as Rundown;

    const { rundown: repaired, repairs } = repairRundown(rundown, []);
    expect(repaired.flatOrder).toStrictEqual(['group', 'nested', '1']);
    expect(repaired.entries.group).toMatchObject({ entries: [] });
    expect(repairs).toStrictEqual([
      { entryId: 'nested', message: 'Groups cannot be nested, removing from group group' },
    ]);
  });

  it('drops event triggers which are not in the current shape, in groups too', () => {
    const valid = { id: 'valid', cycle: TimerLifeCycle.onStart, automationId: 'lights' };
    const older = { id: 'older', title: 'Lights', trigger: TimerLifeCycle.onStart, automationId: 'lights' };
    const rundown = {
      id: 'test',
      title: '',
      order: ['1', 'group'],
      flatOrder: ['1', 'group', '2'],
      entries: {
        '1': { ...makeOntimeEvent({ id: '1' }), triggers: [older, valid] },
        group: makeOntimeGroup({ id: 'group', entries: ['2'] }),
        '2': { ...makeOntimeEvent({ id: '2', parent: 'group' }), triggers: [older] },
      },
      revision: 1,
    } as unknown as Rundown;

    const { rundown: repaired, repairs } = repairRundown(rundown, []);

    expect(repaired.entries).toMatchObject({ '1': { triggers: [valid] }, '2': { triggers: [] } });
    expect(repairs).toStrictEqual([
      { entryId: '1', message: 'Invalid automation trigger, removing' },
      { entryId: '2', message: 'Invalid automation trigger, removing' },
    ]);
  });

  it('reports nothing for a valid rundown', () => {
    const rundown = {
      id: 'test',
      title: '',
      order: ['1', 'group'],
      flatOrder: ['1', 'group', '2'],
      entries: {
        '1': makeOntimeEvent({ id: '1' }),
        group: makeOntimeGroup({ id: 'group', entries: ['2'] }),
        '2': makeOntimeMilestone({ id: '2', parent: 'group' }),
      },
      revision: 1,
    } as Rundown;

    expect(repairRundown(rundown, []).repairs).toStrictEqual([]);
  });
});
