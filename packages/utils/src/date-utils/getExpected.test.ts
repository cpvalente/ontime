import { Day, Duration } from 'ontime-types';

import { MILLIS_PER_HOUR, MILLIS_PER_MINUTE, dayInMs } from './conversionUtils';
import { getDelayedEnd, getDelayedStart, getExpectedEnd, getExpectedStart } from './getExpected';

describe('getExpectedStart()', () => {
  describe('With no offset reset', () => {
    test('ontime', () => {
      const testEvent = {
        timeStart: 100,
        delay: 0,
        dayOffset: 0 as Day,
      };
      const testState = {
        currentDay: 0,
        overlapPush: 0,
        totalGap: 0,
        offset: 0,
        scheduleShift: 0 as Duration,
      };

      expect(getExpectedStart(testEvent, { ...testState, isLinkedToLoaded: false })).toBe(testEvent.timeStart);
      expect(getExpectedStart(testEvent, { ...testState, isLinkedToLoaded: true })).toBe(testEvent.timeStart);
    });

    test('running behind', () => {
      const testEvent = {
        timeStart: 100,
        dayOffset: 0 as Day,
        delay: 0,
      };
      const testState = {
        currentDay: 0,
        overlapPush: 0,
        totalGap: 0,
        offset: 20,
        scheduleShift: 0 as Duration,
      };

      expect(getExpectedStart(testEvent, { ...testState, isLinkedToLoaded: false })).toBe(120);
      expect(getExpectedStart(testEvent, { ...testState, isLinkedToLoaded: true })).toBe(120);
    });

    test('running ahead', () => {
      const testEvent = {
        timeStart: 100,
        dayOffset: 0 as Day,
        delay: 0,
      };
      const testState = {
        currentDay: 0,
        overlapPush: 0,
        totalGap: 0,
        offset: -10,
        scheduleShift: 0 as Duration,
      };

      expect(getExpectedStart(testEvent, { ...testState, isLinkedToLoaded: false })).toBe(100); // <-- when running ahead the unlinked timer stays put
      expect(getExpectedStart(testEvent, { ...testState, isLinkedToLoaded: true })).toBe(90);
    });

    test('running behind with enough gaps', () => {
      const testEvent = {
        timeStart: 100,
        dayOffset: 0 as Day,
        delay: 0,
      };
      const testState = {
        currentDay: 0,
        overlapPush: 0,
        totalGap: 20,
        offset: 20,
        scheduleShift: 0 as Duration,
      };

      expect(getExpectedStart(testEvent, { ...testState, isLinkedToLoaded: false })).toBe(100); // <-- when gap is enough to compensate for the running behind
      // expect(getExpectedStart(testEvent, { ...testState, isLinkedToLoaded: true })).toBe(70); This should not be possible
    });

    test('running behind with too little gaps', () => {
      const testEvent = {
        timeStart: 100,
        dayOffset: 0 as Day,
        delay: 0,
      };
      const testState = {
        currentDay: 0,
        overlapPush: 0,
        totalGap: 10,
        offset: 20,
        scheduleShift: 0 as Duration,
      };

      expect(getExpectedStart(testEvent, { ...testState, isLinkedToLoaded: false })).toBe(110); // <-- when gap is not enough to compensate for the running behind it absorbs at much as possible
      // expect(getExpectedStart(testEvent, { ...testState, isLinkedToLoaded: true })).toBe(70); This should not be possible
    });
  });

  describe('After an offset reset', () => {
    test('basic function', () => {
      const testState = {
        currentDay: 0,
        overlapPush: 0,
        totalGap: 0,
        scheduleShift: 100 as Duration,
        offset: 0,
      };

      const timeStartEvent2 = 10;
      const timeStartEvent3 = 20;

      //event 1 is the currently running event

      //event 2
      expect(
        getExpectedStart(
          { dayOffset: 0 as Day, delay: 0, timeStart: timeStartEvent2 },
          { ...testState, isLinkedToLoaded: true },
        ),
      ).toBe(110);
      expect(
        getExpectedStart(
          { dayOffset: 0 as Day, delay: 0, timeStart: timeStartEvent2 },
          { ...testState, isLinkedToLoaded: false },
        ),
      ).toBe(110);

      //event 3
      expect(
        getExpectedStart(
          { dayOffset: 0 as Day, delay: 0, timeStart: timeStartEvent3 },
          { ...testState, isLinkedToLoaded: true },
        ),
      ).toBe(120);
      expect(
        getExpectedStart(
          { dayOffset: 0 as Day, delay: 0, timeStart: timeStartEvent3 },
          { ...testState, isLinkedToLoaded: false },
        ),
      ).toBe(120);

      // if we actually started 5ms later
      testState.scheduleShift = 105 as Duration;

      //event 2
      expect(
        getExpectedStart(
          { dayOffset: 0 as Day, delay: 0, timeStart: timeStartEvent2 },
          { ...testState, isLinkedToLoaded: true },
        ),
      ).toBe(115);
      expect(
        getExpectedStart(
          { dayOffset: 0 as Day, delay: 0, timeStart: timeStartEvent2 },
          { ...testState, isLinkedToLoaded: false },
        ),
      ).toBe(115);

      //event 3
      expect(
        getExpectedStart(
          { dayOffset: 0 as Day, delay: 0, timeStart: timeStartEvent3 },
          { ...testState, isLinkedToLoaded: true },
        ),
      ).toBe(125);
      expect(
        getExpectedStart(
          { dayOffset: 0 as Day, delay: 0, timeStart: timeStartEvent3 },
          { ...testState, isLinkedToLoaded: false },
        ),
      ).toBe(125);
    });

    test('gaps', () => {
      const testEvent = {
        timeStart: 20,
        dayOffset: 0 as Day,
        delay: 0,
      };
      const testState = {
        currentDay: 0,
        overlapPush: 0,
        totalGap: 10,
        scheduleShift: 100 as Duration,
        offset: 0,
      };

      expect(getExpectedStart(testEvent, { ...testState, isLinkedToLoaded: true })).toBe(120);
      expect(getExpectedStart(testEvent, { ...testState, isLinkedToLoaded: false })).toBe(120);

      // if we actually started 5ms later
      testState.scheduleShift = 105 as Duration;
      expect(getExpectedStart(testEvent, { ...testState, isLinkedToLoaded: true })).toBe(125);
      expect(getExpectedStart(testEvent, { ...testState, isLinkedToLoaded: false })).toBe(125);
    });

    test('added/remove time', () => {
      const testEvent = {
        timeStart: 20,
        dayOffset: 0 as Day,
        delay: 0,
      };
      const testState = {
        currentDay: 0,
        overlapPush: 0,
        totalGap: 0,
        scheduleShift: 100 as Duration,
        offset: 0,
      };

      expect(getExpectedStart(testEvent, { ...testState, isLinkedToLoaded: true })).toBe(120);
      expect(getExpectedStart(testEvent, { ...testState, isLinkedToLoaded: false })).toBe(120);

      testState.offset = -5; // remove 5 with addtime - we are ahead of time

      expect(getExpectedStart(testEvent, { ...testState, isLinkedToLoaded: true })).toBe(115);
      expect(getExpectedStart(testEvent, { ...testState, isLinkedToLoaded: false })).toBe(120); // unlinked events will stay on schedule

      testState.offset = +5; // add 5 with addtime - we are behind

      expect(getExpectedStart(testEvent, { ...testState, isLinkedToLoaded: true })).toBe(125);
      expect(getExpectedStart(testEvent, { ...testState, isLinkedToLoaded: false })).toBe(125);
    });

    test('next day', () => {
      const testState = {
        currentDay: 0,
        overlapPush: 0,
        scheduleShift: 100 as Duration,
        offset: 0,
      };

      // this event will start the current day
      expect(
        getExpectedStart(
          { timeStart: 10, delay: 0, dayOffset: 0 as Day },
          { ...testState, totalGap: 0, isLinkedToLoaded: false },
        ),
      ).toBe(110);

      // this event will start the next day
      // with no reset this would start in dayInMs - 100 since the gap would compensate
      // but after an offset reset with and actual start that is 100 offset it starts in dayInMs
      expect(
        getExpectedStart(
          { timeStart: 0, delay: 0, dayOffset: 1 as Day },
          { ...testState, totalGap: dayInMs - 20, isLinkedToLoaded: false },
        ),
      ).toBe(dayInMs + 100);
    });
  });

  test('overlap with negative total gap', () => {
    const testEvent = {
      timeStart: 5,
      dayOffset: 0 as Day,
      delay: 0,
    };
    const testState = {
      currentDay: 0,
      overlapPush: 0,
      scheduleShift: 100 as Duration,
      offset: 0,
      isLinkedToLoaded: false,
    };

    // the overlap will be pushed out to the expected available time
    expect(getExpectedStart(testEvent, { ...testState, totalGap: -5 })).toBe(110);
  });

  test('overlaps push the event unless the offset pushes it further', () => {
    const testEvent = { timeStart: 30, dayOffset: 0 as Day, delay: 0 };
    const testState = {
      currentDay: 0,
      scheduleShift: 0 as Duration,
      totalGap: 5,
      overlapPush: 5,
      isLinkedToLoaded: false,
    };

    expect(getExpectedStart(testEvent, { ...testState, offset: -20 })).toBe(35);
    expect(getExpectedStart(testEvent, { ...testState, offset: 0 })).toBe(35);
    expect(getExpectedStart(testEvent, { ...testState, offset: 10 })).toBe(35);
    expect(getExpectedStart(testEvent, { ...testState, offset: 12 })).toBe(37);
  });

  test('we started on the day before', () => {
    const testEvent = {
      timeStart: 5,
      dayOffset: 0 as Day,
      delay: 0,
    };
    const testState = {
      currentDay: -1,
      overlapPush: 0,
      scheduleShift: 0 as Duration,
      offset: -1 * MILLIS_PER_HOUR,
      isLinkedToLoaded: true,
      totalGap: 0,
    };
    expect(getExpectedStart(testEvent, { ...testState })).toBe(23 * MILLIS_PER_HOUR + 5);
  });

  test('next day in multi-day rundown', () => {
    const testEvent = {
      timeStart: 5,
      dayOffset: 1 as Day,
      delay: 0,
    };
    const testState = {
      currentDay: -1,
      overlapPush: 0,
      scheduleShift: 0 as Duration,
      offset: -1 * MILLIS_PER_HOUR,
      isLinkedToLoaded: true,
      totalGap: 0,
    };
    expect(getExpectedStart(testEvent, { ...testState })).toBe(23 * MILLIS_PER_HOUR + 5 + dayInMs);
    expect(getExpectedStart(testEvent, { ...testState, currentDay: 0 })).toBe(23 * MILLIS_PER_HOUR + 5);
  });

  test('the schedule shift follows the show start, not the current day', () => {
    // show planned for 23:00 and started at 23:05, now past midnight
    const testEvent = { timeStart: MILLIS_PER_HOUR, dayOffset: 1 as Day, delay: 0 };
    const testState = {
      currentDay: 1,
      overlapPush: 0,
      scheduleShift: (5 * MILLIS_PER_MINUTE) as Duration,
      offset: 2 * MILLIS_PER_MINUTE,
      isLinkedToLoaded: true,
      totalGap: 0,
    };
    expect(getExpectedStart(testEvent, testState)).toBe(MILLIS_PER_HOUR + 7 * MILLIS_PER_MINUTE);
  });
});

describe('getExpectedEnd()', () => {
  const baseState = {
    currentDay: 0,
    totalGap: 0,
    overlapPush: 0,
    scheduleShift: 0 as Duration,
    isLinkedToLoaded: true,
  };

  test('a regular event ends at its expected start plus duration', () => {
    const testEvent = {
      timeStart: 100,
      duration: 50,
      delay: 0,
      dayOffset: 0 as Day,
      countToEnd: false,
    };

    // on schedule
    const expectedStart0 = getExpectedStart(testEvent, { ...baseState, offset: 0 });
    expect(getExpectedEnd(testEvent, expectedStart0, baseState.currentDay, false)).toBe(150);

    // running 20 behind pushes the end out
    const expectedStart20 = getExpectedStart(testEvent, { ...baseState, offset: 20 });
    expect(getExpectedEnd(testEvent, expectedStart20, baseState.currentDay, false)).toBe(170);
  });

  test('a countToEnd event pins to the planned end while in overtime', () => {
    const testEvent = {
      timeStart: 100,
      duration: 50,
      delay: 0,
      dayOffset: 0 as Day,
      countToEnd: true,
    };

    // overtime would otherwise push the end to 170, but countToEnd absorbs it and pins to 150
    const expectedStart = getExpectedStart(testEvent, { ...baseState, offset: 20 });
    expect(getExpectedEnd(testEvent, expectedStart, baseState.currentDay, false)).toBe(150);
  });

  test('an overnight countToEnd event returns a normalised end', () => {
    // event starts at 23:00 and counts to 01:00 the next day -> duration spans midnight
    const timeStart = 23 * MILLIS_PER_HOUR;
    const duration = 2 * MILLIS_PER_HOUR;
    const testEvent = {
      timeStart,
      duration,
      delay: 0,
      dayOffset: 0 as Day,
      countToEnd: true,
    };

    const expectedStart = getExpectedStart(testEvent, { ...baseState, offset: 0 });
    expect(getExpectedEnd(testEvent, expectedStart, baseState.currentDay, false)).toBe(timeStart + duration);
  });

  test('a countToEnd event ignores upstream delays and stays pinned to its fixed end', () => {
    const testEvent = {
      timeStart: 100,
      duration: 50,
      delay: 20,
      dayOffset: 0 as Day,
    };

    // events shift their schedule based on delay...
    const expectedStart = getExpectedStart({ ...testEvent }, { ...baseState, offset: 0 });
    expect(getExpectedEnd({ ...testEvent, countToEnd: false }, expectedStart, baseState.currentDay, false)).toBe(170);

    // ... but count to end events stay pinned to the scheduled end
    const expectedStartCountToEnd = getExpectedStart({ ...testEvent }, { ...baseState, offset: 0 });
    expect(
      getExpectedEnd({ ...testEvent, countToEnd: true }, expectedStartCountToEnd, baseState.currentDay, false),
    ).toBe(150);
  });

  test('a countToEnd event drifts when a delay pushes its start past the fixed end', () => {
    const testEvent = {
      timeStart: 100,
      duration: 50,
      delay: 60,
      dayOffset: 0 as Day,
      countToEnd: true,
    };

    // the delayed start (160) is past the fixed end (150), so the event can no longer
    // finish on time and the end follows the compromised start
    const expectedStart = getExpectedStart(testEvent, { ...baseState, offset: 0 });
    expect(getExpectedEnd(testEvent, expectedStart, baseState.currentDay, false)).toBe(160);
  });

  test('a countToEnd event on a later day keeps the day offset on the end', () => {
    const testEvent = {
      timeStart: 100,
      duration: 50,
      delay: 0,
      dayOffset: 1 as Day,
      countToEnd: true,
    };

    // the scheduled end must include the day offset (timeStart + dayInMs + duration),
    // not collapse to the day-shifted start
    const expectedStart = getExpectedStart(testEvent, { ...baseState, currentDay: 0, offset: 0 });
    expect(getExpectedEnd(testEvent, expectedStart, baseState.currentDay, false)).toBe(150 + dayInMs);

    // when the running event is already on the same day, no extra day is added
    const expectedStartSameDay = getExpectedStart(
      { ...testEvent, dayOffset: 0 as Day },
      { ...baseState, currentDay: 0, offset: 0 },
    );
    expect(
      getExpectedEnd({ ...testEvent, dayOffset: 0 as Day }, expectedStartSameDay, baseState.currentDay, false),
    ).toBe(150);
  });

  test('a countToEnd event is anchored to its wall-clock end after an offset reset', () => {
    const testEvent = {
      timeStart: 100,
      duration: 50,
      delay: 0,
      dayOffset: 0 as Day,
      countToEnd: true,
    };

    const resetState = {
      ...baseState,
      scheduleShift: 30 as Duration,
      offset: 0,
    };

    // a regular event in the same state is shifted by the reset to 180
    const expectedStartRegular = getExpectedStart({ ...testEvent }, resetState);
    expect(
      getExpectedEnd({ ...testEvent, countToEnd: false }, expectedStartRegular, resetState.currentDay, false),
    ).toBe(180);

    // the countToEnd event stays pinned to its wall-clock end (150), not shifted
    const expectedStartCountToEnd = getExpectedStart(testEvent, resetState);
    expect(getExpectedEnd(testEvent, expectedStartCountToEnd, resetState.currentDay, false)).toBe(150);
  });

  describe('the loaded countToEnd event', () => {
    // the runtime offset of a loaded count to end event is the time given to it, plus any overtime
    const timeGiven = 7;
    const testEvent = {
      timeStart: 100,
      duration: 50,
      delay: 0,
      dayOffset: 0 as Day,
      countToEnd: true,
    };

    test('ends at its planned end plus the time given to it', () => {
      const expectedStart = getExpectedStart(testEvent, { ...baseState, offset: timeGiven });
      expect(getExpectedEnd(testEvent, expectedStart, baseState.currentDay, true)).toBe(157);

      // an event which is not loaded absorbs the same offset
      expect(getExpectedEnd(testEvent, expectedStart, baseState.currentDay, false)).toBe(150);
    });

    test('keeps its end when a delay moves its start, as its timer counts to the planned end', () => {
      const delayed = { ...testEvent, delay: 10 };
      const expectedStart = getExpectedStart(delayed, { ...baseState, offset: timeGiven });
      expect(getExpectedEnd(delayed, expectedStart, baseState.currentDay, true)).toBe(157);
    });

    test('ends at its planned end plus the time given to it after an offset reset', () => {
      const actualStart = 30;
      const plannedStart = 0;
      const resetState = {
        ...baseState,
        scheduleShift: actualStart - plannedStart,
        // relative offset as the runtime gives it: absolute - scheduleShift
        offset: timeGiven - (actualStart - plannedStart),
      };

      const expectedStart = getExpectedStart(testEvent, resetState);
      expect(getExpectedEnd(testEvent, expectedStart, resetState.currentDay, true)).toBe(157);
    });
  });
});

describe('delayed times', () => {
  test('a delay moves the start and the end of an event', () => {
    expect(getDelayedStart({ timeStart: 100, delay: 10 })).toBe(110);
    expect(getDelayedEnd({ timeEnd: 200, delay: 10, countToEnd: false })).toBe(210);
  });

  test('a delay never moves the end of a count to end event', () => {
    expect(getDelayedEnd({ timeEnd: 200, delay: 10, countToEnd: true })).toBe(200);
  });

  test('a negative delay can start an event before midnight', () => {
    expect(getDelayedStart({ timeStart: 5, delay: -10 })).toBe(-5);
  });
});

describe('a delay uses up lateness', () => {
  const minute = 60 * 1000;
  const hour = 60 * minute;
  /** a linked event after a delay, planned for 10:00 and told to start at 10:10 */
  const linked = { timeStart: 10 * hour, dayOffset: 0 as Day, delay: 10 * minute };
  const state = { currentDay: 0, overlapPush: 0, isLinkedToLoaded: true, scheduleShift: 0 as Duration };
  // the delay opens a gap to the event before it, which is not delayed
  const getStart = (offset: number) => getExpectedStart(linked, { ...state, totalGap: 10 * minute, offset });

  test('a linked event starts on its delayed time when we are as late as the delay', () => {
    expect(getStart(10 * minute)).toBe(10 * hour + 10 * minute);
  });

  test('a linked event is late only by what the delay does not use up', () => {
    expect(getStart(15 * minute)).toBe(10 * hour + 15 * minute);
  });

  test('a linked event still moves ahead of its schedule with the event before it', () => {
    expect(getStart(-5 * minute)).toBe(10 * hour + 5 * minute);
  });
});
