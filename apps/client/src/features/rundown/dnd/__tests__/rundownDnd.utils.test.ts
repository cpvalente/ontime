import { SupportedEntry } from 'ontime-types';

import { type DropTarget, type RowDragData, getDropProblem } from '../rundownDnd.utils';

const event: RowDragData = { scopeId: 'left', rowId: 'event', type: SupportedEntry.Event, parent: null };
const group: RowDragData = { scopeId: 'left', rowId: 'group', type: SupportedEntry.Group, parent: null };

const over = (row: Partial<RowDragData>): DropTarget => ({
  scopeId: 'right',
  kind: 'row',
  row: { scopeId: 'right', rowId: 'other', type: SupportedEntry.Event, parent: null, ...row },
  placement: 'after',
});

const drop = { dragged: event, target: over({}), isSameRundown: false, isTargetCollapsed: false, takesLoaded: false };

describe('getDropProblem()', () => {
  it.each([
    ['an event into a group of another rundown', { target: over({ parent: 'other-group' }) }],
    ['a group beside an event', { dragged: group }],
    ['a group into an empty rundown', { dragged: group, target: { scopeId: 'right', kind: 'empty' } as DropTarget }],
  ])('allows %s', (_case, change) => {
    expect(getDropProblem({ ...drop, ...change })).toBeNull();
  });

  it('keeps the loaded event in its rundown, also when the other one is empty', () => {
    const problem = 'The loaded event stays in its rundown';
    expect(getDropProblem({ ...drop, takesLoaded: true })).toBe(problem);
    expect(getDropProblem({ ...drop, takesLoaded: true, target: { scopeId: 'right', kind: 'empty' } })).toBe(problem);
  });

  it('does not nest a group', () => {
    const problem = 'Groups cannot be nested';
    expect(getDropProblem({ ...drop, dragged: group, target: over({ parent: 'other-group' }) })).toBe(problem);
    const ownEnd = over({ rowId: 'end-group', type: 'end-group' });
    expect(getDropProblem({ ...drop, dragged: group, target: ownEnd, isSameRundown: true })).toBe(problem);
    // a duplicated rundown has the same ids
    expect(getDropProblem({ ...drop, dragged: group, target: ownEnd })).toBeNull();
  });

  it('does not drop on a table', () => {
    expect(getDropProblem({ ...drop, target: { scopeId: 'right', kind: 'table' } })).toMatch('Show the list');
  });
});
