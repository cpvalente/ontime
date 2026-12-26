import { OntimeEvent, PlayableEvent } from 'ontime-types';
import { MILLIS_PER_HOUR, MILLIS_PER_MINUTE, createEvent } from 'ontime-utils';

import { ExtendedEntry, initRundownMetadata } from '../../../common/utils/rundownMetadata';
import {
  calculateTimelineLayout,
  getBlockSize,
  getElementPosition,
  getGroupBands,
  getLanes,
  getPlannedTimes,
  getRunningPosition,
  getSchedule,
  getScopedRundown,
  getTimelineEvents,
  getUpcomingEvents,
} from '../timeline.utils';

function makeEvent(
  id: string,
  timeStart: number,
  duration: number,
  patch: Partial<Omit<OntimeEvent, 'skip'>> = {},
): ExtendedEntry<PlayableEvent> {
  const event = createEvent({ id, timeStart, duration, ...patch }, id);
  if (!event) throw new Error('Invalid event fixture');
  return { ...event, ...initRundownMetadata(null, new Map()).metadata, skip: false };
}

describe('getElementPosition()', () => {
  const scheduleStart = 8 * MILLIS_PER_HOUR; // 8:00
  const scheduleEnd = 12 * MILLIS_PER_HOUR; // 12:00
  const containerWidth = 1000;

  it('calculates proportional positions correctly', () => {
    const eventStart = 9 * MILLIS_PER_HOUR; // 9:00
    const eventDuration = MILLIS_PER_HOUR; // 1 hour duration

    const result = getElementPosition(scheduleStart, scheduleEnd, eventStart, eventDuration, containerWidth);

    // In a 4-hour window (1000px), 1 hour should take up 250px
    // Event starts 1 hour after schedule start, so left should be 250px
    expect(result.left).toBe(250);
    expect(result.width).toBe(250);
  });

  it('calculates small durations correctly', () => {
    const eventStart = 9 * MILLIS_PER_HOUR;
    const eventDuration = MILLIS_PER_HOUR / 60; // 1 minute duration

    const result = getElementPosition(scheduleStart, scheduleEnd, eventStart, eventDuration, containerWidth);

    // In a 4-hour window, 1 minute should be proportionally small
    const expectedWidth = (eventDuration * containerWidth) / (scheduleEnd - scheduleStart);
    expect(result.width).toBe(expectedWidth);
  });

  it('handles events at schedule boundaries correctly', () => {
    // Event starts at schedule start
    const result1 = getElementPosition(scheduleStart, scheduleEnd, scheduleStart, MILLIS_PER_HOUR, containerWidth);
    expect(result1.left).toBe(0);
    expect(result1.width).toBe(250);

    // Event ends at schedule end
    const result2 = getElementPosition(
      scheduleStart,
      scheduleEnd,
      scheduleEnd - MILLIS_PER_HOUR,
      MILLIS_PER_HOUR,
      containerWidth,
    );
    expect(result2.left).toBe(750);
    expect(result2.width).toBe(250);
  });
});

describe('calculateTimelineLayout()', () => {
  const scheduleStart = 8 * MILLIS_PER_HOUR; // 8:00
  const scheduleEnd = 12 * MILLIS_PER_HOUR; // 12:00
  const containerWidth = 1000;
  const MIN_WIDTH = 50;

  it('returns original positions when no scaling is needed', () => {
    const events = [
      { start: 9 * MILLIS_PER_HOUR, duration: MILLIS_PER_HOUR }, // 1-hour event
      { start: 10 * MILLIS_PER_HOUR, duration: MILLIS_PER_HOUR }, // Another 1-hour event
    ];

    const result = calculateTimelineLayout(events, scheduleStart, scheduleEnd, containerWidth, true, MIN_WIDTH);

    expect(result.scale).toBe(1);
    expect(result.totalWidth).toBe(containerWidth);
    expect(result.positions[0].width).toBe(250); // 1 hour = 250px in a 1000px/4hr window
    expect(result.positions[1].width).toBe(250);
  });

  it('scales positions when events are smaller than minimum width', () => {
    const events = [
      { start: 9 * MILLIS_PER_HOUR, duration: MILLIS_PER_HOUR / 60 }, // 1-minute event
      { start: 10 * MILLIS_PER_HOUR, duration: MILLIS_PER_HOUR }, // 1-hour event
    ];

    const result = calculateTimelineLayout(events, scheduleStart, scheduleEnd, containerWidth, true, MIN_WIDTH);

    // Scale should be calculated to make the 1-minute event MIN_WIDTH
    const baseWidth = (events[0].duration * containerWidth) / (scheduleEnd - scheduleStart);
    const expectedScale = MIN_WIDTH / baseWidth;

    expect(result.scale).toBe(expectedScale);
    expect(result.positions[0].width).toBe(MIN_WIDTH);
    expect(result.totalWidth).toBe(containerWidth * expectedScale);
  });

  it('maintains relative proportions when scaling', () => {
    const events = [
      { start: 9 * MILLIS_PER_HOUR, duration: MILLIS_PER_HOUR / 60 }, // 1-minute event
      { start: 10 * MILLIS_PER_HOUR, duration: MILLIS_PER_HOUR }, // 1-hour event
    ];

    const result = calculateTimelineLayout(events, scheduleStart, scheduleEnd, containerWidth, true, MIN_WIDTH);

    // Ratio between 1 hour and 1 minute should be maintained
    expect(result.positions[1].width / result.positions[0].width).toBeCloseTo(60);
  });

  it('correctly positions events relative to each other after scaling', () => {
    const events = [
      { start: 9 * MILLIS_PER_HOUR, duration: MILLIS_PER_HOUR / 60 }, // 1-minute at 9:00
      { start: 10 * MILLIS_PER_HOUR, duration: MILLIS_PER_HOUR / 60 }, // 1-minute at 10:00
    ];

    const result = calculateTimelineLayout(events, scheduleStart, scheduleEnd, containerWidth, true, MIN_WIDTH);

    // Events should maintain their relative spacing after scaling
    const hourWidth = result.positions[1].left - result.positions[0].left;
    const scaledHourInTimeline = (containerWidth * result.scale) / 4; // 4 hours total
    expect(hourWidth).toBeCloseTo(scaledHourInTimeline);
  });

  it('handles overlapping events correctly', () => {
    const events = [
      { start: 9 * MILLIS_PER_HOUR, duration: MILLIS_PER_HOUR * 2 }, // 2-hour event from 9:00 to 11:00
      { start: 10 * MILLIS_PER_HOUR, duration: MILLIS_PER_HOUR }, // 1-hour event from 10:00 to 11:00
    ];

    const result = calculateTimelineLayout(events, scheduleStart, scheduleEnd, containerWidth, true, MIN_WIDTH);

    expect(result.positions[0].left).toBe(250); // Starts at 9:00
    expect(result.positions[0].width).toBe(500); // 2 hours wide
    expect(result.positions[1].left).toBe(500); // Starts at 10:00
    expect(result.positions[1].width).toBe(250); // 1 hour wide
  });

  it('handles empty events array', () => {
    const result = calculateTimelineLayout([], scheduleStart, scheduleEnd, containerWidth, true, MIN_WIDTH);

    expect(result.scale).toBe(1);
    expect(result.totalWidth).toBe(containerWidth);
    expect(result.positions).toEqual([]);
  });

  it('handles events at timeline boundaries', () => {
    const events = [
      { start: scheduleStart, duration: MILLIS_PER_HOUR }, // Event at start
      { start: scheduleEnd - MILLIS_PER_HOUR, duration: MILLIS_PER_HOUR }, // Event at end
    ];

    const result = calculateTimelineLayout(events, scheduleStart, scheduleEnd, containerWidth, true, MIN_WIDTH);

    expect(result.positions[0].left).toBe(0);
    expect(result.positions[1].left).toBe(750);
    expect(result.positions[0].width).toBe(250);
    expect(result.positions[1].width).toBe(250);
  });
});

describe('getTimelineEvents()', () => {
  it('leaves out events without length so that the layout keeps its scale', () => {
    const start = 9 * MILLIS_PER_HOUR;
    const timelineEvents = getTimelineEvents([
      makeEvent('cue', start, 0),
      makeEvent('talk', start, MILLIS_PER_HOUR),
      {
        ...makeEvent('delayed-past-end', start + MILLIS_PER_HOUR, 10 * MILLIS_PER_MINUTE, { countToEnd: true }),
        delay: 10 * MILLIS_PER_MINUTE,
      },
      makeEvent('closing', start + MILLIS_PER_HOUR, MILLIS_PER_HOUR),
    ]);
    expect(timelineEvents.map(({ event }) => event.id)).toEqual(['talk', 'closing']);

    const { positions, totalWidth } = calculateTimelineLayout(
      timelineEvents,
      start,
      start + 2 * MILLIS_PER_HOUR,
      1000,
      true,
    );
    expect(totalWidth).toBe(1000);
    expect(positions).toEqual([
      { left: 0, width: 500 },
      { left: 500, width: 500 },
    ]);
  });
});

describe('getElementPosition() across midnight', () => {
  it('places events in a schedule which ends on the following day', () => {
    const scheduleStart = 22 * MILLIS_PER_HOUR;
    const scheduleEnd = 2 * MILLIS_PER_HOUR; // 02:00 next day, a 4 hour schedule
    const position = getElementPosition(scheduleStart, scheduleEnd, 23 * MILLIS_PER_HOUR, MILLIS_PER_HOUR, 400);
    expect(position).toStrictEqual({ left: 100, width: 100 });
  });
});

describe('getUpcomingEvents()', () => {
  const events = [makeEvent('a', 0, 1000), makeEvent('b', 1000, 1000), makeEvent('c', 2000, 1000)];

  it('offers the first events as upcoming when nothing is selected', () => {
    const { now, next, followedBy } = getUpcomingEvents(events, null);
    expect([now?.id ?? null, next?.id, followedBy?.id]).toStrictEqual([null, 'a', 'b']);
  });

  it('follows the selected event', () => {
    const { now, next, followedBy } = getUpcomingEvents(events, 'a');
    expect([now?.id, next?.id, followedBy?.id]).toStrictEqual(['a', 'b', 'c']);
  });

  it('has nothing after the last event', () => {
    const { now, next, followedBy } = getUpcomingEvents(events, 'c');
    expect(now?.id).toBe('c');
    expect(next).toBeNull();
    expect(followedBy).toBeNull();
  });

  it('returns nothing for an empty rundown', () => {
    expect(getUpcomingEvents([], 'a')).toStrictEqual({ now: null, next: null, followedBy: null });
  });
});

describe('getScopedRundown()', () => {
  const rundown = [makeEvent('a', 0, 1000), makeEvent('b', 1000, 1000), makeEvent('c', 2000, 1000)];
  const getIds = (selectedId: string | null, hidePast: boolean, events: ExtendedEntry<OntimeEvent>[] = rundown) =>
    getScopedRundown(events, selectedId, hidePast).map((event) => event.id);

  it('only has events which will play', () => {
    expect(getIds(null, false, [rundown[0], { ...rundown[1], skip: true }])).toStrictEqual(['a']);
  });

  it('can hide events before the selected one', () => {
    expect(getIds('b', false)).toStrictEqual(['a', 'b', 'c']);
    expect(getIds('b', true)).toStrictEqual(['b', 'c']);
  });

  it('keeps the whole rundown when asked to hide past events but nothing is selected', () => {
    expect(getIds(null, true)).toStrictEqual(['a', 'b', 'c']);
  });
});

describe('getSchedule()', () => {
  const hour = MILLIS_PER_HOUR;

  it('starts with the earliest event, also if a negative delay moved it before the first', () => {
    const events = getTimelineEvents([
      makeEvent('a', 9 * hour, hour),
      { ...makeEvent('b', 10 * hour, hour), delay: -2 * hour },
    ]);
    expect(getSchedule(events)).toStrictEqual({ start: 8 * hour, end: 10 * hour });
  });

  it('ends with the latest event, also if a longer one started before the last', () => {
    const events = getTimelineEvents([makeEvent('a', 9 * hour, 4 * hour), makeEvent('b', 10 * hour, hour)]);
    expect(getSchedule(events)).toStrictEqual({ start: 9 * hour, end: 13 * hour });
  });

  it('goes over midnight', () => {
    const events = getTimelineEvents([makeEvent('a', 23 * hour, hour), { ...makeEvent('b', 0, hour), dayOffset: 1 }]);
    expect(getSchedule(events)).toStrictEqual({ start: 23 * hour, end: 25 * hour });
  });
});

describe('getLanes()', () => {
  it('gives all the height to events which follow each other', () => {
    expect(
      getLanes([
        { start: 0, duration: 10 },
        { start: 10, duration: 10 },
      ]),
    ).toStrictEqual([
      { lane: 0, lanes: 1 },
      { lane: 0, lanes: 1 },
    ]);
  });

  it('splits the height only for events which overlap', () => {
    expect(
      getLanes([
        { start: 0, duration: 10 },
        { start: 5, duration: 10 },
        { start: 10, duration: 10 },
        { start: 20, duration: 10 },
      ]),
    ).toStrictEqual([
      { lane: 0, lanes: 2 },
      { lane: 1, lanes: 2 },
      { lane: 0, lanes: 2 },
      { lane: 0, lanes: 1 },
    ]);
  });

  it('has as many lanes as events at the same time, in any order', () => {
    const lanes = getLanes([
      { start: 5, duration: 10 },
      { start: 0, duration: 10 },
      { start: 6, duration: 1 },
    ]);
    expect(lanes.map(({ lane }) => lane)).toStrictEqual([1, 0, 2]);
    expect(lanes.every(({ lanes }) => lanes === 3)).toBe(true);
  });
});

describe('getGroupBands()', () => {
  it('goes from the first to the last event of each group, and leaves out the others', () => {
    const inGroup = (id: string, parent: string | null) => ({
      event: { ...makeEvent(id, 0, 1000), parent, groupColour: parent ? 'red' : undefined },
    });
    const events = [inGroup('a', 'g1'), inGroup('b', 'g1'), inGroup('c', null), inGroup('d', 'g2')];
    const positions = [0, 100, 200, 300].map((left) => ({ left, width: 100 }));
    expect(getGroupBands(events, positions)).toStrictEqual([
      { id: 'g1', colour: 'red', left: 0, width: 200 },
      { id: 'g2', colour: 'red', left: 300, width: 100 },
    ]);
  });
});

describe('getBlockSize()', () => {
  const wall = { isSmall: false, isLongTime: false, isDelayed: false };

  it.each([
    [30, { size: 'empty', hasTimes: false }],
    [48, { size: 'sideways', hasTimes: false }],
    [150, { size: 'medium', hasTimes: false }],
    [200, { size: 'medium', hasTimes: true }],
    [320, { size: 'full', hasTimes: true }],
  ])('loses its texts as it gets narrower, at %ipx', (width, expected) => {
    expect(getBlockSize(width, 'Mira Vale', wall)).toStrictEqual(expected);
  });

  it('turns sideways when the longest word does not fit', () => {
    expect(getBlockSize(150, 'Changeover', wall).size).toBe('sideways');
    expect(getBlockSize(200, 'Changeover', wall).size).toBe('medium');
  });

  it('needs less space on a phone, and more for a 12 hour clock', () => {
    expect(getBlockSize(210, 'Mira Vale', { ...wall, isSmall: true }).size).toBe('full');
    expect(getBlockSize(330, 'Mira Vale', { ...wall, isLongTime: true }).size).toBe('medium');
  });
});

describe('getPlannedTimes()', () => {
  it('moves both times with the delay, except for a deadline', () => {
    const delay = -5 * MILLIS_PER_MINUTE;
    const event = { ...makeEvent('a', MILLIS_PER_HOUR, MILLIS_PER_HOUR), timeEnd: 2 * MILLIS_PER_HOUR, delay };
    expect(getPlannedTimes(event)).toMatchObject({
      plannedStart: MILLIS_PER_HOUR + delay,
      plannedEnd: 2 * MILLIS_PER_HOUR + delay,
    });
    expect(getPlannedTimes({ ...event, countToEnd: true }).plannedEnd).toBe(2 * MILLIS_PER_HOUR);
  });
});

describe('getRunningPosition()', () => {
  const running = { position: { left: 100, width: 200 }, total: 1000, minOverrun: 14 };

  it('stays in the event until it is over', () => {
    expect(getRunningPosition({ ...running, progress: 0, current: 1000 })).toBe(100);
    expect(getRunningPosition({ ...running, progress: 50, current: 500 })).toBe(200);
    expect(getRunningPosition({ ...running, progress: 100, current: 0 })).toBe(300);
  });

  it('goes past the end in overtime, at the same pace', () => {
    expect(getRunningPosition({ ...running, progress: 100, current: -500 })).toBe(400);
  });

  it('shows overtime from its first second', () => {
    expect(getRunningPosition({ ...running, progress: 100, current: -1 })).toBe(314);
  });
});
