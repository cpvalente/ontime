import type { OntimeEvent } from 'ontime-types';

import { dayInMs } from '../date-utils/conversionUtils.js';
import { isNewLatest } from '../date-utils/isNewLatest.js';

export interface GroupSpan<T> {
  firstEvent: T | null;
  /** the one which ends last */
  latestEvent: T | null;
  duration: number;
}

/**
 * A group runs from the start of its first event to the end of the one which ends last
 * It is measured from their times, since a gap may be from an event before the group
 * @param events the playable events of the group, in order
 */
export function getGroupSpan<T extends Pick<OntimeEvent, 'timeStart' | 'duration' | 'dayOffset'>>(
  events: T[],
): GroupSpan<T> {
  if (events.length === 0) return { firstEvent: null, latestEvent: null, duration: 0 };

  const firstEvent = events[0];
  const latestEvent = events.reduce((latest, event) => (isNewLatest(event, latest) ? event : latest));
  const days = latestEvent.dayOffset - firstEvent.dayOffset;
  const duration = days * dayInMs + latestEvent.timeStart + latestEvent.duration - firstEvent.timeStart;
  return { firstEvent, latestEvent, duration };
}
