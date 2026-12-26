import { MaybeNumber, OntimeEvent, TimerState } from 'ontime-types';
import { millisToString, removeLeadingZero } from 'ontime-utils';

import { getOffsetText } from '../../common/utils/offset';
import { timerPlaceholderMin } from '../../common/utils/styleUtils';
import { formatScheduleTime } from '../../common/utils/time';
import { getMainText, isOvertime } from '../common/viewUtils';

export function getFormattedScheduleTimes(data: {
  offset: number;
  actualStart: MaybeNumber;
  expectedEnd: MaybeNumber;
}) {
  return {
    actualStart: formatScheduleTime(data.actualStart),
    expectedEnd: formatScheduleTime(data.expectedEnd),
    offset: getOffsetText(data.offset),
  };
}

export function getFormattedEventData(
  eventNow: OntimeEvent | null,
  timer: TimerState,
  mainSource: keyof OntimeEvent | null,
) {
  return {
    title: getMainText(eventNow, mainSource) || '-',
    startedAt: formatScheduleTime(timer.startedAt),
    // the expected finish has passed, the event ends when it is stopped
    expectedEnd: isOvertime(timer.current) ? null : formatScheduleTime(timer.expectedFinish),
    timer: removeLeadingZero(millisToString(timer.current, { fallback: timerPlaceholderMin })),
  };
}
