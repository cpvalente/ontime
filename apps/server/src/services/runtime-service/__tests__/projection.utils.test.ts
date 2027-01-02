import { type OntimeEntry, type OntimeEvent, Playback, type Rundown } from 'ontime-types';
import { MILLIS_PER_HOUR as hour, MILLIS_PER_MINUTE as minute, createEvent, dayInMs } from 'ontime-utils';

import { makeOntimeDelay, makeOntimeGroup, makeRundown } from '../../../api-data/rundown/__mocks__/rundown.mocks.js';
import { processRundown } from '../../../api-data/rundown/rundown.dao.js';
import { type ProjectionRuntime, type ScheduleProjection, projectSchedule } from '../projection.utils.js';

function event(id: string, timeStart: number, timeEnd: number, patch: Partial<OntimeEvent> = {}): OntimeEvent {
  return createEvent({ id, timeStart, timeEnd, ...patch }) as OntimeEvent;
}

function project(
  entries: OntimeEntry[],
  {
    late = 0,
    startedLate = late,
    loadedId = null,
    currentDay = 0,
  }: { late?: number; startedLate?: number } & Partial<ProjectionRuntime> = {},
  order = entries.map(({ id }) => id),
): ScheduleProjection {
  const rundown: Rundown = makeRundown({
    entries: Object.fromEntries(entries.map((entry) => [entry.id, entry])),
    order,
  });
  const metadata = processRundown(rundown, []);
  const offset = { absolute: late, relative: late, startedLate };
  return projectSchedule(metadata, metadata, { loadedId, playback: Playback.Play, offset, currentDay });
}

const find = ({ events }: ScheduleProjection, id: string) => events.find((event) => event.id === id);

describe('projectSchedule()', () => {
  test('a linked chain passes lateness on until a gap absorbs it', () => {
    const { events, showEnd } = project(
      [
        event('past', 8 * hour, 9 * hour),
        event('live', 9 * hour, 10 * hour),
        event('linked', 10 * hour, 11 * hour, { linkStart: true }),
        event('gap', 11 * hour + 5 * minute, 12 * hour),
        event('bigGap', 13 * hour, 14 * hour),
      ],
      { loadedId: 'live', late: 15 * minute },
    );

    expect(events.map(({ id, expectedStart, plannedStart }) => [id, expectedStart - plannedStart])).toEqual([
      ['live', 15 * minute],
      ['linked', 15 * minute],
      ['gap', 10 * minute],
      ['bigGap', 0],
    ]);
    expect(showEnd).toEqual({ planned: 14 * hour, expected: 14 * hour });
  });

  test('the live event keeps the start it had, however long it runs over', () => {
    const { events } = project([event('live', 9 * hour, 10 * hour), event('next', 10 * hour, 11 * hour)], {
      loadedId: 'live',
      startedLate: minute,
      late: 10 * minute,
    });

    expect(events[0]).toMatchObject({ expectedStart: 9 * hour + minute, expectedEnd: 10 * hour + 10 * minute });
    expect(events[1].expectedStart).toBe(10 * hour + 10 * minute);
  });

  test('a count to end event holds its deadline while it has slack, and moves once it is missed', () => {
    const entries = [
      event('live', 9 * hour, 10 * hour),
      event('hardOut', 10 * hour, 10 * hour + 20 * minute, { linkStart: true, countToEnd: true }),
    ];

    expect(find(project(entries, { loadedId: 'live', late: 15 * minute }), 'hardOut')).toMatchObject({
      expectedStart: 10 * hour + 15 * minute,
      expectedEnd: 10 * hour + 20 * minute,
      deadlineSlack: 5 * minute,
    });
    expect(find(project(entries, { loadedId: 'live', late: 25 * minute }), 'hardOut')).toMatchObject({
      expectedEnd: 10 * hour + 25 * minute,
      deadlineSlack: -5 * minute,
    });
    expect(find(project(entries, { loadedId: 'hardOut' }), 'hardOut')?.deadlineSlack).toBeNull();
  });

  test('times run past midnight, and are counted from the day playback is in', () => {
    const entries = [event('late', 23 * hour, hour), event('night', hour, 2 * hour, { linkStart: true })];

    const evening = project(entries, { loadedId: 'late', late: 10 * minute });
    expect(evening.showEnd).toEqual({ planned: dayInMs + 2 * hour, expected: dayInMs + 2 * hour + 10 * minute });
    expect(find(evening, 'night')).toMatchObject({ plannedStart: dayInMs + hour, delayedEnd: dayInMs + 2 * hour });

    const afterMidnight = project(entries, { loadedId: 'late', late: 10 * minute, currentDay: 1 });
    expect(find(afterMidnight, 'late')).toMatchObject({ plannedStart: -hour, expectedEnd: hour + 10 * minute });
    expect(afterMidnight.showEnd).toEqual({ planned: 2 * hour, expected: 2 * hour + 10 * minute });
  });

  test('with nothing loaded, every playable event is expected on the delayed plan', () => {
    const { events, showEnd } = project([
      event('first', 9 * hour, 10 * hour),
      makeOntimeDelay({ id: 'delay', duration: 10 * minute }),
      event('cut', 10 * hour, 10 * hour + minute, { skip: true }),
      event('second', 10 * hour, 11 * hour),
    ]);

    expect(events.map(({ id }) => id)).toEqual(['first', 'second']);
    expect(events[1]).toMatchObject({
      plannedStart: 10 * hour,
      delayedStart: 10 * hour + 10 * minute,
      delayedEnd: 11 * hour + 10 * minute,
      expectedStart: 10 * hour + 10 * minute,
      expectedEnd: 11 * hour + 10 * minute,
    });
    expect(showEnd).toEqual({ planned: 11 * hour, expected: 11 * hour + 10 * minute });
  });

  test('a group ends with its last playable event', () => {
    const { groups } = project(
      [
        makeOntimeGroup({ id: 'group', title: 'Interviews', entries: ['live', 'last', 'cut'] }),
        event('live', 9 * hour, 10 * hour),
        event('last', 10 * hour, 11 * hour, { linkStart: true }),
        event('cut', 11 * hour, 12 * hour, { skip: true }),
      ],
      { loadedId: 'live', late: 5 * minute },
      ['group'],
    );

    expect(groups).toEqual([
      { id: 'group', title: 'Interviews', plannedEnd: 11 * hour, expectedEnd: 11 * hour + 5 * minute },
    ]);
  });
});
