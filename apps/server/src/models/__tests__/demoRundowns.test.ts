import { TimeOfDay, isOntimeEvent } from 'ontime-types';
import { MILLIS_PER_HOUR, dayInMs } from 'ontime-utils';

import { processRundown } from '../../api-data/rundown/rundown.dao.js';
import { makeDemoProject } from '../demoProject.js';

function loadStageRundown(timeOfDay: number) {
  const { rundowns, customFields } = makeDemoProject(timeOfDay as TimeOfDay);
  const { entries } = processRundown(rundowns.default, customFields);
  return Object.values(entries);
}

describe('makeDemoProject()', () => {
  it.each([
    { name: 'across midnight', createdAt: 22 * MILLIS_PER_HOUR + 1, start: 22.5 * MILLIS_PER_HOUR },
    { name: 'just before midnight', createdAt: dayInMs - 1, start: 0 },
  ])('has a three hour show without gaps from the next half hour, $name', ({ createdAt, start }) => {
    const events = loadStageRundown(createdAt)
      .filter(isOntimeEvent)
      .filter((event) => !event.skip);

    expect(events[0].timeStart).toBe(start);
    expect(events.at(-1)?.timeEnd).toBe((start + 3 * MILLIS_PER_HOUR) % dayInMs);
    expect(events.reduce((total, event) => total + event.duration, 0)).toBe(3 * MILLIS_PER_HOUR);
    expect(events.every((event) => event.gap === 0)).toBe(true);
  });
});
