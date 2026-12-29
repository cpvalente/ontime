import {
  type EntryId,
  type MaybeNumber,
  type MaybeString,
  type Offset,
  type OntimeEvent,
  type Playback,
  type Rundown,
  isOntimeGroup,
} from 'ontime-types';
import {
  type ExpectedTimes,
  dayInMs,
  getExpectedSchedule,
  getPlannedScheduleTimes,
  getUpcomingEvents,
} from 'ontime-utils';

import type { RundownMetadata } from '../../api-data/rundown/rundown.types.js';

type EventProjection = Pick<OntimeEvent, 'id' | 'cue' | 'title' | 'flag'> & {
  groupId: MaybeString;
  plannedStart: number;
  plannedEnd: number;
  delayedStart: number;
  delayedEnd: number;
  expectedStart: number;
  expectedEnd: number;
  /**
   * only for count to end events: what is left to play in, from the expected end of the event before to the deadline
   * negative when the deadline is missed, null if nothing is projected before it, eg: the event is live
   */
  deadlineSlack?: MaybeNumber;
};

type GroupProjection = { id: EntryId; title: string; plannedEnd: number; expectedEnd: number };

export type ScheduleProjection = {
  showEnd: { planned: number; expected: number } | null;
  groups: GroupProjection[];
  events: EventProjection[];
};

export type ProjectionRuntime = {
  loadedId: MaybeString;
  playback: Playback;
  offset: Pick<Offset, 'absolute' | 'relative'> & {
    /** how late the loaded event started, unlike the offset it does not grow with overtime or pauses */
    startedLate: number;
  };
  /** rundown day playback is in, times are counted from its midnight */
  currentDay: number;
};

/**
 * Projects the loaded event and every playable event after it, or all of them when none is loaded
 * Uses the calculations of the views and of the runtime's expected ends, so all of them show the same times
 */
export function projectSchedule(
  { entries }: Pick<Rundown, 'entries'>,
  metadata: Pick<RundownMetadata, 'timedEventOrder' | 'firstStart' | 'totalDuration'>,
  { loadedId, playback, offset, currentDay }: ProjectionRuntime,
): ScheduleProjection {
  const upcoming = getUpcomingEvents(entries, metadata.timedEventOrder, loadedId);
  const { absolute, relative } = offset;
  const schedule = getExpectedSchedule(upcoming, { loadedId, currentDay, playback, absolute, relative });
  const events: EventProjection[] = [];
  const groups = new Map<EntryId, GroupProjection>();

  for (const event of upcoming) {
    const { id } = event;
    const expected = schedule.get(id) as ExpectedTimes;
    const delayed = getPlannedScheduleTimes(event, currentDay);
    const dayStart = (event.dayOffset - currentDay) * dayInMs;
    const plannedStart = dayStart + event.timeStart;
    const plannedEnd = plannedStart + event.duration;
    const previous = events.at(-1);

    events.push({
      id,
      cue: event.cue,
      title: event.title,
      flag: event.flag,
      groupId: event.parent,
      plannedStart,
      plannedEnd,
      // the schedule times plan with the delays
      delayedStart: delayed.plannedStart,
      delayedEnd: delayed.plannedEnd,
      expectedStart: id === loadedId ? delayed.plannedStart + offset.startedLate : expected.start,
      expectedEnd: expected.end,
      ...(event.countToEnd && { deadlineSlack: previous ? plannedEnd - previous.expectedEnd : null }),
    });

    const group = event.parent === null ? undefined : entries[event.parent];
    if (group && isOntimeGroup(group)) {
      // the last event of the group sets its end
      groups.set(group.id, { id: group.id, title: group.title, plannedEnd, expectedEnd: expected.end });
    }
  }

  const last = events.at(-1);
  return {
    showEnd:
      last === undefined || metadata.firstStart === null
        ? null
        : {
            planned: metadata.firstStart + metadata.totalDuration - currentDay * dayInMs,
            expected: last.expectedEnd,
          },
    groups: [...groups.values()],
    events,
  };
}
