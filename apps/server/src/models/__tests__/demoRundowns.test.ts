import { isOntimeEvent } from 'ontime-types';

import { processRundown } from '../../api-data/rundown/rundown.dao.js';
import { demoDb } from '../demoProject.js';

describe('demo rundowns', () => {
  it.each(Object.entries(demoDb.rundowns))('%s keeps its times when it is loaded', (_id, rundown) => {
    const { entries } = processRundown(rundown, demoDb.customFields);
    // the gap is calculated on load and not stored
    for (const entry of Object.values(entries)) {
      if (isOntimeEvent(entry)) entry.gap = 0;
    }
    expect(entries).toStrictEqual(rundown.entries);
  });
});
