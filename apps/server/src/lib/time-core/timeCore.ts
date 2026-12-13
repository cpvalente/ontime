import { Day, Duration, Instant, TimeOfDay } from 'ontime-types';
import { MILLIS_PER_MINUTE, dayInMs } from 'ontime-utils';

/** Returns the current instant */
export function now(): Instant {
  return Date.now() as Instant;
}

/**
 * Converts an instant to milliseconds since midnight in the local timezone
 * - Accounts for the system's timezone offset including DST
 * - Result is always in the range [0, dayInMs)
 */
export function toTimeOfDay(instant: Instant): TimeOfDay {
  const tzOffset = new Date(instant).getTimezoneOffset() * MILLIS_PER_MINUTE;
  return ((((instant - tzOffset) % dayInMs) + dayInMs) % dayInMs) as TimeOfDay;
}

/**
 * Returns the current time of day in milliseconds since midnight
 */
export function timeOfDayNow(): TimeOfDay {
  return toTimeOfDay(now());
}

/**
 * Returns the instant the local clock shows the given time of day, some calendar days after the given instant's day
 * - Any instant of a day stands for that day, eg: (at, 0, 0) is the midnight which started it
 * - Follows the local calendar, so a DST change in between keeps the time of day
 */
export function instantOnDay(dayOf: Instant, days: Day, clock: TimeOfDay): Instant {
  const date = new Date(dayOf);
  date.setDate(date.getDate() + days);
  date.setHours(0, 0, 0, clock);
  return date.getTime() as Instant;
}

/**
 * Converts a time of day to an instant anchored to the same day as the reference
 * - Uses the reference instant to determine which calendar day to anchor to
 * - Not for past times of day: 23:50 anchored at 00:10 lands in the future, use lastInstantAt
 */
export function toInstant(clock: TimeOfDay, reference: Instant): Instant {
  const referenceClock = toTimeOfDay(reference);
  const dayStart = reference - referenceClock;
  return (dayStart + clock) as Instant;
}

/**
 * Returns the latest instant, at or before the reference, when the local clock showed the given time of day
 * - Use to recover when a past time of day happened, eg: 23:50 seen at 00:10 is 20 minutes ago
 * - Follows the local calendar, so a DST change between the two keeps the time of day
 */
export function lastInstantAt(clock: TimeOfDay, reference: Instant): Instant {
  const date = new Date(reference);
  date.setHours(0, 0, 0, clock);
  if (date.getTime() > reference) {
    date.setDate(date.getDate() - 1);
    date.setHours(0, 0, 0, clock);
  }
  return date.getTime() as Instant;
}

/**
 * Returns the time between two instants as the local wall clock shows it
 * - A DST change between them adds or removes its hour, so timers follow the planned times of day
 * - Result is positive when 'since' is before 'now'
 */
export function wallTimeSince(now: Instant, since: Instant): Duration {
  return (localMillis(now) - localMillis(since)) as Duration;
}

/** milliseconds since the epoch, read on the local wall clock */
function localMillis(instant: Instant): number {
  return instant - new Date(instant).getTimezoneOffset() * MILLIS_PER_MINUTE;
}

/**
 * Returns the duration elapsed since a past instant
 * Result is positive when 'since' is before 'now'
 */
export function timeSince(now: Instant, since: Instant): Duration {
  return (now - since) as Duration;
}

/**
 * Returns the duration remaining until a future instant
 * Result is positive when 'until' is after 'now'
 */
export function timeUntil(now: Instant, until: Instant): Duration {
  return (until - now) as Duration;
}

/**
 * Moves an instant forward or backward by a duration
 * Use a negative duration to move backward
 */
export function addDuration(instant: Instant, duration: Duration | Duration[]): Instant {
  const totalDuration = Array.isArray(duration) ? duration.reduce((total, current) => total + current, 0) : duration;

  return (instant + totalDuration) as Instant;
}

/**
 * Calculates elapsed time on the clock from a starting time to the current time
 * Handles overnight crossing (when current < start, assumes we've crossed midnight)
 */
export function elapsedTime(current: TimeOfDay, start: TimeOfDay): Duration {
  return (current < start ? current + dayInMs - start : current - start) as Duration;
}

/**
 * Calculates the number of calendar days elapsed since a start epoch
 * Uses local midnight as day boundaries (DST-safe via timezone offset)
 */
export function daysSinceStart(startEpoch: Instant, currentEpoch: Instant): Day {
  const startOffset = new Date(startEpoch).getTimezoneOffset() * MILLIS_PER_MINUTE;
  const currentOffset = new Date(currentEpoch).getTimezoneOffset() * MILLIS_PER_MINUTE;

  const startDaySerial = Math.floor((startEpoch - startOffset) / dayInMs);
  const currentDaySerial = Math.floor((currentEpoch - currentOffset) / dayInMs);

  return (currentDaySerial - startDaySerial) as Day;
}
