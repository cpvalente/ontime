import {
  EntryId,
  OntimeDelay,
  OntimeEntry,
  OntimeEvent,
  OntimeGroup,
  RundownEntries,
  SupportedEntry,
} from 'ontime-types';

import {
  getAdjacentDayStarts,
  getDropDestination,
  makeRevealLocation,
  makeSortableList,
  moveDown,
  moveUp,
  orderEntries,
} from '../rundown.utils';

describe('makeSortableList()', () => {
  it('generates a list with group ends', () => {
    const order = ['group-1', '2', 'group-3', 'group-4'];
    const entries: RundownEntries = {
      'group-1': { type: SupportedEntry.Group, id: 'group-1', entries: ['11'] } as OntimeGroup,
      '11': { type: SupportedEntry.Event, id: '11', parent: 'group-1' } as OntimeEvent,
      '2': { type: SupportedEntry.Event, id: '2', parent: null } as OntimeEvent,
      'group-3': { type: SupportedEntry.Group, id: 'group-3', entries: ['31'] } as OntimeGroup,
      '31': { type: SupportedEntry.Event, id: '31', parent: 'group-3' } as OntimeEvent,
      'group-4': { type: SupportedEntry.Group, id: 'group-4', entries: [] as string[] } as OntimeGroup,
    };

    const sortableList = makeSortableList(order, entries);
    expect(sortableList).toStrictEqual([
      'group-1',
      '11',
      'end-group-1',
      '2',
      'group-3',
      '31',
      'end-group-3',
      'group-4',
      'end-group-4',
    ]);
  });

  it('closes dangling group', () => {
    const order = ['group'];
    const entries: RundownEntries = {
      group: { type: SupportedEntry.Group, id: 'group-1', entries: ['11', '12'] } as OntimeGroup,
      '11': { type: SupportedEntry.Event, id: '11', parent: 'group-1' } as OntimeEvent,
      '12': { type: SupportedEntry.Event, id: '12', parent: 'group-1' } as OntimeEvent,
    };

    const sortableList = makeSortableList(order, entries);
    expect(sortableList).toStrictEqual(['group-1', '11', '12', 'end-group-1']);
  });

  it('handles a list with just groups', () => {
    const order = ['group-1', 'group-2'];
    const entries: RundownEntries = {
      'group-1': { type: SupportedEntry.Group, id: 'group-1', entries: [] as string[] } as OntimeGroup,
      'group-2': { type: SupportedEntry.Group, id: 'group-2', entries: [] as string[] } as OntimeGroup,
    };

    const sortableList = makeSortableList(order, entries);
    expect(sortableList).toStrictEqual(['group-1', 'end-group-1', 'group-2', 'end-group-2']);
  });
});

describe('moveUp()', () => {
  const rundown = {
    entries: {
      '1': { id: '1', type: 'event', parent: null } as OntimeEvent,
      '2': { id: '2', type: 'event', parent: null } as OntimeEvent,
      '3': { id: '3', type: 'event', parent: null } as OntimeEvent,
      group: { id: 'group', type: 'group', entries: ['11', '12'] } as OntimeGroup,
      '11': { id: '11', type: 'event', parent: 'group' } as OntimeEvent,
      '12': { id: '12', type: 'event', parent: 'group' } as OntimeEvent,
      '4': { id: '4', type: 'event', parent: null } as OntimeEvent,
      group2: { id: 'group2', type: 'group', entries: [] as EntryId[] } as OntimeGroup,
      '5': { id: '5', type: 'event', parent: null } as OntimeEvent,
    },
    order: ['1', '2', '3', 'group', '4', 'group2', '5'],
    flatOrder: ['1', '2', '3', 'group', '11', '12', '4', 'group2', '5'],
  };

  it('moving the first event is a noop', () => {
    expect(moveUp('1', rundown.flatOrder, rundown.entries)).toStrictEqual({
      destinationId: null,
      order: 'before',
    });
  });

  it('moves an entry up in the rundown', () => {
    expect(moveUp('2', rundown.flatOrder, rundown.entries)).toStrictEqual({
      destinationId: '1',
      order: 'before',
    });
  });

  it('moves an entry up inside a group', () => {
    expect(moveUp('12', rundown.flatOrder, rundown.entries)).toStrictEqual({
      destinationId: '11',
      order: 'before',
    });
  });

  it('moves an entry up into an empty group', () => {
    expect(moveUp('5', rundown.flatOrder, rundown.entries)).toStrictEqual({
      destinationId: 'group2',
      order: 'insert',
    });
  });

  it('moves an entry up into a group', () => {
    expect(moveUp('4', rundown.flatOrder, rundown.entries)).toStrictEqual({
      destinationId: '12',
      order: 'after',
    });
  });

  it('moves an entry up out of a group', () => {
    expect(moveUp('11', rundown.flatOrder, rundown.entries)).toStrictEqual({
      destinationId: 'group',
      order: 'before',
    });
  });

  it('moves a group in the rundown', () => {
    expect(moveUp('group', rundown.flatOrder, rundown.entries)).toStrictEqual({
      destinationId: '3',
      order: 'before',
    });
  });

  it('swaps two groups', () => {
    const rundown = {
      entries: {
        group: { id: 'group', type: 'group', entries: ['11'] } as OntimeGroup,
        '11': { id: '11', type: 'event', parent: 'group' } as OntimeEvent,
        group2: { id: 'group2', type: 'group', entries: [] as EntryId[] } as OntimeGroup,
      },
      order: ['group', 'group2'],
      flatOrder: ['group', '11', 'group2'],
    };
    expect(moveUp('group2', rundown.flatOrder, rundown.entries)).toStrictEqual({
      destinationId: 'group',
      order: 'before',
    });
  });

  it('moves before a group', () => {
    const rundown = {
      entries: {
        group: { id: 'group', type: 'group', entries: ['11'] } as OntimeGroup,
        '11': { id: '11', type: 'event', parent: 'group' } as OntimeEvent,
      },
      order: ['group'],
      flatOrder: ['group', '11'],
    };
    expect(moveUp('11', rundown.flatOrder, rundown.entries)).toStrictEqual({
      destinationId: 'group',
      order: 'before',
    });
  });
});

describe('moveDown()', () => {
  const rundown = {
    entries: {
      '1': { id: '1', type: 'event', parent: null } as OntimeEvent,
      '2': { id: '2', type: 'event', parent: null } as OntimeEvent,
      '3': { id: '3', type: 'event', parent: null } as OntimeEvent,
      group: { id: 'group', type: 'group', entries: ['11', '12'] } as OntimeGroup,
      '11': { id: '11', type: 'event', parent: 'group' } as OntimeEvent,
      '12': { id: '12', type: 'event', parent: 'group' } as OntimeEvent,
      '4': { id: '4', type: 'event', parent: null } as OntimeEvent,
      group2: { id: 'group2', type: 'group', entries: [] as EntryId[] } as OntimeGroup,
      '5': { id: '5', type: 'event', parent: null } as OntimeEvent,
    },
    order: ['1', '2', '3', 'group', '4', 'group2', '5'],
    flatOrder: ['1', '2', '3', 'group', '11', '12', '4', 'group2', '5'],
  };

  it('moving the last event is a noop', () => {
    expect(moveDown('5', rundown.flatOrder, rundown.entries)).toStrictEqual({
      destinationId: null,
      order: 'after',
    });
  });

  it('moves an entry down in the rundown', () => {
    expect(moveDown('2', rundown.flatOrder, rundown.entries)).toStrictEqual({
      destinationId: '3',
      order: 'after',
    });
  });

  it('moves an entry down inside a group', () => {
    expect(moveDown('11', rundown.flatOrder, rundown.entries)).toStrictEqual({
      destinationId: '12',
      order: 'after',
    });
  });

  it('moves an entry down into an empty group', () => {
    expect(moveDown('4', rundown.flatOrder, rundown.entries)).toStrictEqual({
      destinationId: 'group2',
      order: 'insert',
    });
  });

  it('moves an entry down out of a group', () => {
    expect(moveDown('12', rundown.flatOrder, rundown.entries)).toStrictEqual({
      destinationId: 'group',
      order: 'after',
    });
  });

  it('moves an entry down into a group', () => {
    expect(moveDown('3', rundown.flatOrder, rundown.entries)).toStrictEqual({
      destinationId: '11',
      order: 'before',
    });
  });

  it('moves a group in the rundown', () => {
    expect(moveDown('group', rundown.flatOrder, rundown.entries)).toStrictEqual({
      destinationId: '4',
      order: 'after',
    });
  });

  it('swaps two groups', () => {
    const rundown = {
      entries: {
        group: { id: 'group', type: 'group', entries: ['11'] } as OntimeGroup,
        '11': { id: '11', type: 'event', parent: 'group' } as OntimeEvent,
        group2: { id: 'group2', type: 'group', entries: [] as EntryId[] } as OntimeGroup,
      },
      order: ['group', 'group2'],
      flatOrder: ['group', '11', 'group2'],
    };
    expect(moveDown('group', rundown.flatOrder, rundown.entries)).toStrictEqual({
      destinationId: 'group2',
      order: 'after',
    });
  });

  it('moves after a group', () => {
    const rundown = {
      entries: {
        group: { id: 'group', type: 'group', entries: ['11'] } as OntimeGroup,
        '11': { id: '11', type: 'event', parent: 'group' } as OntimeEvent,
      },
      order: ['group'],
      flatOrder: ['group', '11'],
    };
    expect(moveDown('11', rundown.flatOrder, rundown.entries)).toStrictEqual({
      destinationId: 'group',
      order: 'after',
    });
  });
});

describe('orderEntries()', () => {
  it('should return an empty array when both inputs are empty', () => {
    const unorderedArray: string[] = [];
    const flatOrder: string[] = [];
    const result = orderEntries(unorderedArray, flatOrder);
    expect(result).toEqual([]);
  });

  it('should return an ordered array based on flatOrder', () => {
    const unorderedArray = ['b', 'a', 'c'];
    const flatOrder = ['a', 'b', 'c'];
    const result = orderEntries(unorderedArray, flatOrder);
    expect(result).toEqual(['a', 'b', 'c']);
  });

  it('should ignore elements in unorderedArray not present in flatOrder', () => {
    const unorderedArray = ['b', 'a', 'c', 'd'];
    const flatOrder = ['a', 'b', 'c'];
    const result = orderEntries(unorderedArray, flatOrder);
    expect(result).toEqual(['a', 'b', 'c']);
  });

  it('should handle cases where flatOrder has elements not in unorderedArray', () => {
    const unorderedArray = ['b', 'a'];
    const flatOrder = ['a', 'b', 'c'];
    const result = orderEntries(unorderedArray, flatOrder);
    expect(result).toEqual(['a', 'b']);
  });

  it('should return an empty array if unorderedArray has no matching elements in flatOrder', () => {
    const unorderedArray = ['x', 'y', 'z'];
    const flatOrder = ['a', 'b', 'c'];
    const result = orderEntries(unorderedArray, flatOrder);
    expect(result).toEqual([]);
  });
});

describe('makeRevealLocation()', () => {
  const reveal = makeRevealLocation(100);
  const viewport = { viewportTop: 0, viewportBottom: 1000 };
  const locationParams = { index: 4, behavior: 'smooth' as const };

  test('does not scroll an entry which is in view', () => {
    expect(reveal({ ...viewport, itemTop: 400, itemBottom: 450, locationParams })).toBeNull();
  });

  test.each([
    { itemTop: 50, itemBottom: 100, align: 'start', offset: -100 },
    { itemTop: 880, itemBottom: 950, align: 'end', offset: 100 },
  ])('reveals a row inside the $align margin', ({ itemTop, itemBottom, align, offset }) => {
    expect(reveal({ ...viewport, itemTop, itemBottom, locationParams })).toMatchObject({ align, offset });
  });

  test.each([
    { itemTop: 0, itemBottom: 300 },
    { itemTop: -40, itemBottom: 260 },
  ])('does not move a row taller than the view which already covers it: %j', (row) => {
    expect(reveal({ viewportTop: 0, viewportBottom: 260, ...row, locationParams })).toBeNull();
  });

  test('shrinks the margin when the view is too short for it', () => {
    const short = { viewportTop: 0, viewportBottom: 260 };
    // a 110px row leaves 75px on each side: it is in view
    expect(reveal({ ...short, itemTop: 75, itemBottom: 185, locationParams })).toBeNull();
    expect(reveal({ ...short, itemTop: 200, itemBottom: 310, locationParams })).toMatchObject({
      align: 'end',
      offset: 75,
    });
    // a row taller than the view aligns without a margin
    const tall = reveal({ ...short, itemTop: -400, itemBottom: -100, locationParams });
    expect(tall).toMatchObject({ align: 'start' });
    expect(tall?.offset).toBeCloseTo(0);
  });
});

describe('getAdjacentDayStarts()', () => {
  const event = (id: string, dayOffset: number, parent: EntryId | null = null) =>
    ({ type: SupportedEntry.Event, id, dayOffset, parent }) as OntimeEvent;
  const makeRundown = (entries: OntimeEntry[]) => ({
    entries: Object.fromEntries(entries.map((entry) => [entry.id, entry])),
    flatOrder: entries.map((entry) => entry.id),
  });

  const threeDays = makeRundown([event('1', 0), event('2', 0), event('3', 1), event('4', 2), event('5', 2)]);

  it.each([
    { name: 'first', dayOffset: 0, previous: null, next: '3' },
    { name: 'middle', dayOffset: 1, previous: '1', next: '4' },
    { name: 'last', dayOffset: 2, previous: '3', next: null },
  ])('finds the days around the $name day', ({ dayOffset, previous, next }) => {
    expect(getAdjacentDayStarts(threeDays, dayOffset)).toStrictEqual({ previous, next });
  });

  it('finds days inside groups, ignoring other entries', () => {
    const rundown = makeRundown([
      { type: SupportedEntry.Delay, id: 'delay' } as OntimeDelay,
      { type: SupportedEntry.Group, id: 'group-1' } as OntimeGroup,
      event('11', 0, 'group-1'),
      { type: SupportedEntry.Group, id: 'group-2' } as OntimeGroup,
      event('21', 0, 'group-2'),
      event('22', 1, 'group-2'),
    ]);
    expect(getAdjacentDayStarts(rundown, 1)).toStrictEqual({ previous: '11', next: null });
    expect(getAdjacentDayStarts(rundown, 0)).toStrictEqual({ previous: null, next: '22' });
  });
});

describe('getDropDestination()', () => {
  const entries: RundownEntries = {
    event: { type: SupportedEntry.Event, id: 'event', parent: null } as OntimeEvent,
    group: { type: SupportedEntry.Group, id: 'group', entries: ['first', 'last'] } as OntimeGroup,
    empty: { type: SupportedEntry.Group, id: 'empty', entries: [] as string[] } as OntimeGroup,
  };

  it.each([
    ['beside an event', 'event', 'after', false, { destinationId: 'event', order: 'after' }],
    ['above a group', 'group', 'before', false, { destinationId: 'group', order: 'before' }],
    ['at the top of a group, below its header', 'group', 'after', false, { destinationId: 'first', order: 'before' }],
    ['in an empty group, below its header', 'empty', 'after', false, { destinationId: 'empty', order: 'insert' }],
    ['at the end of a group, above its end', 'end-group', 'before', false, { destinationId: 'group', order: 'insert' }],
    ['out of a group, below its end', 'end-group', 'after', false, { destinationId: 'group', order: 'after' }],
    ['a group below a group, not inside it', 'group', 'after', true, { destinationId: 'group', order: 'after' }],
  ] as const)('drops %s', (_case, rowId, placement, isDroppingGroup, destination) => {
    expect(getDropDestination(rowId, placement, entries, isDroppingGroup)).toStrictEqual(destination);
  });
});
