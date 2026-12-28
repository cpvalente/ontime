import { type OntimeEvent, type OntimeGroup, type RundownEntries, SupportedEntry } from 'ontime-types';

import { type DropTarget, type RowDragData, getDropDestination, getDropProblem } from '../rundownDnd.utils';

describe('getDropProblem()', () => {
  const event = { rowId: 'event', type: SupportedEntry.Event };
  const group = { rowId: 'group', type: SupportedEntry.Group };
  const onRow = (row: Partial<RowDragData>, placement: 'before' | 'after' = 'after'): DropTarget => ({
    kind: 'row',
    row: { kind: 'row', scopeId: 'right', rowId: 'other', type: SupportedEntry.Event, parent: null, ...row },
    placement,
  });
  const onEmpty: DropTarget = { kind: 'empty', scopeId: 'right' };
  const onOwnEnd = onRow({ rowId: 'end-group', type: 'end-group' });
  const drop = {
    dragged: event,
    target: onRow({}),
    isSameRundown: false,
    isTargetCollapsed: false,
    takesLoaded: false,
  };

  it.each([
    ['an event into a group', { target: onRow({ parent: 'other-group' }) }],
    ['a group beside an event', { dragged: group }],
    ['a group into an empty rundown', { dragged: group, target: onEmpty }],
    ['a group above a group', { dragged: group, target: onRow({ type: SupportedEntry.Group }, 'before') }],
    [
      'a group below a closed group',
      { dragged: group, target: onRow({ type: SupportedEntry.Group }), isTargetCollapsed: true },
    ],
    // a duplicated rundown has the same ids
    ['a group below its double in another rundown', { dragged: group, target: onOwnEnd }],
  ])('allows %s', (_case, change) => {
    expect(getDropProblem({ ...drop, ...change })).toBeNull();
  });

  it.each([
    ['a group into a group', { dragged: group, target: onRow({ parent: 'other-group' }) }],
    ['a group below the header of an open group', { dragged: group, target: onRow({ type: SupportedEntry.Group }) }],
    ['a group into itself', { dragged: group, target: onOwnEnd, isSameRundown: true }],
    ['the loaded event out of its rundown', { takesLoaded: true }],
    ['the loaded event into an empty rundown', { takesLoaded: true, target: onEmpty }],
    ['an entry on a table', { target: { kind: 'table' } as DropTarget }],
    ['an entry outside of the rundowns', { target: { kind: 'outside' } as DropTarget }],
  ])('refuses %s', (_case, change) => {
    expect(getDropProblem({ ...drop, ...change })).not.toBeNull();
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
