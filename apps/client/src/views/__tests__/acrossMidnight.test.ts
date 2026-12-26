import { Day, Duration, OntimeEvent, SupportedEntry } from 'ontime-types';
import { MILLIS_PER_HOUR, MILLIS_PER_MINUTE } from 'ontime-utils';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import type { ExtendedEntry } from '../../common/utils/rundownMetadata';
import ScheduleItem from '../common/schedule/ScheduleItem';
import { extendEventData } from '../countdown/countdown.utils';
import { ScheduleTime } from '../countdown/CountdownSubscriptions';
import Timeline from '../timeline/Timeline';

const hour = MILLIS_PER_HOUR;
const minute = MILLIS_PER_MINUTE;

const runtime = vi.hoisted(() => ({ clock: 0, currentDay: 0, offset: 0, scheduleShift: 0 as Duration }));

vi.mock('../../common/hooks/useSocket', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useExpectedScheduleData: () => runtime,
  useExpectedStartData: () => runtime,
}));
// without a screen there is no space for texts
vi.mock('@mantine/hooks', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useViewportSize: () => ({ width: 1920, height: 1080 }),
}));
vi.mock('../common/schedule/schedule.options', () => ({ useScheduleOptions: () => ({ showExpected: true }) }));
vi.mock('../timeline/timeline.options', () => ({ useTimelineOptions: () => ({ fixedSize: true }) }));
vi.mock('../../translation/TranslationProvider', () => ({
  useTranslation: () => ({ getLocalizedString: (key: string) => key }),
}));

/** planned from 00:30 to 01:30 on the rundown's second day */
const event = {
  id: 'event',
  type: SupportedEntry.Event,
  timeStart: 0.5 * hour,
  timeEnd: 1.5 * hour,
  duration: hour,
  dayOffset: 1 as Day,
  delay: 0,
  totalGap: 0,
  overlapPush: 0,
  isLinkedToLoaded: true,
  colour: '#fff',
} as ExtendedEntry<OntimeEvent>;

function readTimes(markup: string) {
  return markup.match(/\d\d:\d\d/g);
}

function readStates(markup: string) {
  return markup.match(/(?<=--)(over|under)/g);
}

describe.each([
  {
    when: 'early, before midnight',
    now: { clock: 23.5 * hour, currentDay: 0, offset: -10 * minute },
    expected: { timeUntil: '50m', start: '00:20', end: '01:20', state: 'under' },
  },
  {
    when: 'late, after midnight',
    now: { clock: 0.25 * hour, currentDay: 1, offset: 10 * minute },
    expected: { timeUntil: '25m', start: '00:40', end: '01:40', state: 'over' },
  },
])('an event after midnight, running 10 minutes $when', ({ now, expected }) => {
  beforeEach(() => {
    Object.assign(runtime, now);
  });

  it('shows the time until it starts in the timeline', () => {
    const markup = renderToStaticMarkup(
      createElement(Timeline, {
        rundown: [event],
        selectedEventId: null,
      }),
    );
    expect(markup).toContain(`>${expected.timeUntil}<`);
  });

  it('shows its expected times in the backstage schedule', () => {
    const markup = renderToStaticMarkup(createElement(ScheduleItem, event));
    expect(readTimes(markup)).toEqual(['00:30', expected.start, expected.end]);
    expect(readStates(markup)).toEqual([expected.state, expected.state]);
  });

  it('shows its planned and expected times in the countdown', () => {
    const { currentDay, scheduleShift, offset } = runtime;
    const countdownEvent = extendEventData(event, currentDay, scheduleShift, offset, {});
    const markup = renderToStaticMarkup(createElement(ScheduleTime, { event: countdownEvent, showExpected: true }));
    expect(readTimes(markup)).toEqual(['00:30', expected.start, expected.end]);
    expect(readStates(markup)).toEqual([expected.state, expected.state]);
  });
});

it('shows the time of day of an event from before midnight, after midnight', () => {
  Object.assign(runtime, { clock: 0.25 * hour, currentDay: 1, offset: 0 });
  const yesterday = { ...event, timeStart: 22 * hour, timeEnd: 23 * hour, dayOffset: 0 as Day };

  expect(readTimes(renderToStaticMarkup(createElement(ScheduleItem, yesterday)))).toEqual(['22:00', '23:00']);
  const countdownEvent = extendEventData(yesterday, 1, runtime.scheduleShift, 0, {});
  const markup = renderToStaticMarkup(createElement(ScheduleTime, { event: countdownEvent, showExpected: false }));
  expect(readTimes(markup)).toEqual(['22:00', '23:00']);
});

it('marks a delayed event which is on time as delayed in the backstage schedule', () => {
  Object.assign(runtime, { clock: 23.5 * hour, currentDay: 0, offset: 0 });
  const delayed = { ...event, delay: 10 * minute };
  const readDelays = (markup: string) => markup.match(/entry-times--delay\b/g);

  expect(readDelays(renderToStaticMarkup(createElement(ScheduleItem, delayed)))).toHaveLength(2);
  // a delay does not move a deadline
  const deadline = renderToStaticMarkup(createElement(ScheduleItem, { ...delayed, countToEnd: true }));
  expect(readDelays(deadline)).toHaveLength(1);
  expect(readDelays(renderToStaticMarkup(createElement(ScheduleItem, event)))).toBeNull();
});
