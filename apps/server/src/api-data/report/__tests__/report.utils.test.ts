import type { OntimeEventReport, OntimeReport, PlayableEvent } from 'ontime-types';
import { dayInMs, MILLIS_PER_HOUR, MILLIS_PER_MINUTE } from 'ontime-utils';

import { makeOntimeEvent, makeRundown } from '../../rundown/__mocks__/rundown.mocks.js';
import { getActualShowTimes, getPlannedShowDuration, getReportSummary } from '../report.utils.js';

function makeReport(patch: Partial<OntimeEventReport>): OntimeEventReport {
  return {
    startedAt: 0,
    startedAtDay: 0,
    endedAt: 0,
    endedAtDay: 0,
    scheduledStart: 0,
    scheduledDay: 0,
    scheduledDuration: 0,
    ...patch,
  };
}

describe('getActualShowTimes()', () => {
  it('preserves long gaps within the same day', () => {
    const report: OntimeReport = {
      morning: makeReport({ startedAt: 6 * MILLIS_PER_HOUR, endedAt: 7 * MILLIS_PER_HOUR }),
      evening: makeReport({ startedAt: 20 * MILLIS_PER_HOUR, endedAt: 21 * MILLIS_PER_HOUR }),
    };

    expect(getActualShowTimes(report)).toEqual({
      actualStart: 6 * MILLIS_PER_HOUR,
      actualEnd: 21 * MILLIS_PER_HOUR,
      actualDuration: 15 * MILLIS_PER_HOUR,
    });
  });

  it('orders events by their captured day across midnight', () => {
    const report: OntimeReport = {
      beforeMidnight: makeReport({
        startedAt: dayInMs - 10 * MILLIS_PER_MINUTE,
        endedAt: dayInMs - 5 * MILLIS_PER_MINUTE,
      }),
      afterMidnight: makeReport({
        startedAt: 0,
        startedAtDay: 1,
        endedAt: 10 * MILLIS_PER_MINUTE,
        endedAtDay: 1,
      }),
    };

    expect(getActualShowTimes(report).actualDuration).toBe(20 * MILLIS_PER_MINUTE);
  });
});

it('derives planned duration from playable, non-skipped events', () => {
  const first = makeOntimeEvent({
    id: 'first',
    dayOffset: 0,
    timeStart: 23 * MILLIS_PER_HOUR,
    duration: MILLIS_PER_HOUR,
  }) as PlayableEvent;
  const last = makeOntimeEvent({
    id: 'last',
    dayOffset: 1,
    timeStart: MILLIS_PER_HOUR,
    duration: MILLIS_PER_HOUR,
  }) as PlayableEvent;
  const skipped = makeOntimeEvent({ id: 'skipped', dayOffset: 2, timeStart: 0, duration: MILLIS_PER_HOUR, skip: true });
  const rundown = makeRundown({
    order: [first.id, last.id, skipped.id],
    entries: { [first.id]: first, [last.id]: last, [skipped.id]: skipped },
  });

  expect(getPlannedShowDuration(rundown)).toBe(3 * MILLIS_PER_HOUR);
});

describe('getReportSummary()', () => {
  const rundown = makeRundown({
    entries: { first: makeOntimeEvent({ id: 'first', cue: '1', title: 'Opening', flag: true }) },
    order: ['first'],
    flatOrder: ['first'],
  });
  const show = {
    plannedStart: null,
    plannedEnd: null,
    plannedDuration: null,
    actualStart: null,
    actualEnd: null,
    actualDuration: null,
  };

  it('measures an event which crosses midnight against its plan', () => {
    const eventReports = {
      first: makeReport({
        scheduledStart: 23 * MILLIS_PER_HOUR,
        scheduledDuration: 2 * MILLIS_PER_HOUR,
        startedAt: 23 * MILLIS_PER_HOUR + 5 * MILLIS_PER_MINUTE,
        endedAt: MILLIS_PER_HOUR,
        endedAtDay: 1,
      }),
    };

    expect(getReportSummary({ eventReports, rundown, show }, {}).events).toEqual([
      expect.objectContaining({
        cue: '1',
        title: 'Opening',
        flag: true,
        startedLate: 5 * MILLIS_PER_MINUTE,
        actualDuration: 2 * MILLIS_PER_HOUR - 5 * MILLIS_PER_MINUTE,
        overran: -5 * MILLIS_PER_MINUTE,
      }),
    ]);
  });

  it('leaves out an event which was loaded and stopped without starting', () => {
    const eventReports = { first: makeReport({ startedAt: null, startedAtDay: null, endedAt: 9 * MILLIS_PER_HOUR }) };
    const summary = getReportSummary({ eventReports, rundown, show: { ...show, actualEnd: 9 * MILLIS_PER_HOUR } }, {});

    expect(summary.events).toEqual([]);
    expect(summary.show.actualEnd).toBeNull();
  });

  it('lists events in the order they ran, leaving a running one without a duration', () => {
    // added to the rundown after the report took its snapshot
    const added = makeOntimeEvent({ id: 'added', cue: '2' });
    const eventReports = {
      added: makeReport({ startedAt: 10 * MILLIS_PER_HOUR, endedAt: null, endedAtDay: null }),
      first: makeReport({ startedAt: 9 * MILLIS_PER_HOUR, endedAt: 10 * MILLIS_PER_HOUR }),
    };

    const ended = { actualEnd: 10 * MILLIS_PER_HOUR, actualDuration: MILLIS_PER_HOUR };
    const summary = getReportSummary({ eventReports, rundown, show: { ...show, ...ended } }, { added });
    const { events } = summary;

    expect(events.map((event) => event.cue)).toEqual(['1', '2']);
    expect(events[1]).toMatchObject({ actualDuration: null, overran: null });
    expect(summary.show).toMatchObject({ actualEnd: null, actualDuration: null });
  });
});
