import { createGroup } from 'ontime-utils';

import { makeFixtureEvent, makeFixtureProject, makeFixtureRundown } from './fixtureProject.js';

const note = 'Check the stage plot, the lighting state and the presenter notes before the cue. '.repeat(4);

/**
 * A project too large for one websocket message (256 KB inbound limit), so it moves as a file
 * Built from the index only, every call gives the same project
 */
export function makeLargeProject(entries = 2000, entriesPerGroup = 20) {
  const groups = Array.from({ length: Math.ceil(entries / entriesPerGroup) }, (_, g) => ({
    group: createGroup({ id: `g${String(g).padStart(3, '0')}`, title: `Block ${g + 1}` }),
    entries: Array.from({ length: Math.min(entriesPerGroup, entries - g * entriesPerGroup) }, (_, i) => {
      const index = g * entriesPerGroup + i;
      const minute = index % (24 * 60);
      const start = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
      return makeFixtureEvent(`e${String(index).padStart(4, '0')}`, `Cue ${index + 1}`, start, 1, { note });
    }),
  }));
  return makeFixtureProject('Large project', [makeFixtureRundown('main', 'Long show', groups)]);
}
