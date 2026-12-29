import type { OntimeEvent } from 'ontime-types';
import { type getExpectedSchedule, getPlannedScheduleTimes } from 'ontime-utils';

export type ExpectedSchedule = { currentDay: number; times: ReturnType<typeof getExpectedSchedule> };

/** An event which is over or skipped is not expected any more, and is given its planned times */
export function getScheduleTimes(
  event: Pick<OntimeEvent, 'id' | 'timeStart' | 'dayOffset' | 'delay' | 'countToEnd' | 'duration'>,
  { currentDay, times }: ExpectedSchedule,
) {
  const { plannedStart, plannedEnd } = getPlannedScheduleTimes(event, currentDay);
  const { start: expectedStart, end: expectedEnd } = times.get(event.id) ?? { start: plannedStart, end: plannedEnd };
  return { plannedStart, plannedEnd, expectedStart, expectedEnd };
}
