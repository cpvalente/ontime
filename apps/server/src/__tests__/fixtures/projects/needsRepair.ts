import { createGroup } from 'ontime-utils';

import { makeFixtureEvent, makeFixtureProject } from './fixtureProject.js';

/**
 * A rundown with the broken references a hand edited or corrupt file can hold
 * Each one is repaired, and reported, when the project is parsed
 */
export const needsRepair = makeFixtureProject('Needs repair', [
  {
    id: 'main',
    title: 'Main',
    order: ['outer', 'kept', 'missing', 'kept'],
    flatOrder: [],
    entries: {
      outer: createGroup({ id: 'outer', title: 'Outer', entries: ['inner', 'ghost', 'nested'] }),
      // a group cannot hold another group
      inner: createGroup({ id: 'inner', title: 'Inner', entries: ['lost-child'] }),
      'lost-child': makeFixtureEvent('lost-child', 'Child of the inner group', '09:30', 10),
      nested: makeFixtureEvent('nested', 'Nested', '09:00', 10),
      kept: makeFixtureEvent('kept', 'Kept', '09:10', 10),
      // in no list
      orphan: makeFixtureEvent('orphan', 'Orphan', '09:20', 10),
    },
    revision: 0,
  },
]);
