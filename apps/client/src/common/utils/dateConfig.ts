import { MaybeNumber } from 'ontime-types';
import { MILLIS_PER_HOUR, MILLIS_PER_MINUTE, formatFromMillis } from 'ontime-utils';

/**
 * Parses a value in millis to a string which encodes a delay
 * @param millis
 * @param format
 */
export function millisToDelayString(millis: MaybeNumber, format: 'compact' | 'expanded' = 'compact'): string {
  if (millis == null || millis === 0) {
    return '';
  }

  const isNegative = millis < 0;
  const absMillis = Math.abs(millis);
  const isCompact = format === 'compact';
  const delayed = isCompact ? '+' : 'delayed by ';
  const ahead = isCompact ? '-' : 'ahead by ';

  if (absMillis < MILLIS_PER_MINUTE) {
    return `${isNegative ? ahead : delayed}${formatFromMillis(absMillis, 's')} sec`;
  } else if (absMillis < MILLIS_PER_HOUR && absMillis % MILLIS_PER_MINUTE === 0) {
    return `${isNegative ? ahead : delayed}${formatFromMillis(absMillis, 'm')} min`;
  }

  return `${isNegative ? ahead : delayed}${formatFromMillis(absMillis, 'HH:mm:ss')}`;
}

/**
 * When something was last changed, in the words a person scans for: today and yesterday with the time,
 * the day and month with the time this year, the full date before that
 * @param value an ISO date, or a date
 * @param now the moment to count from
 * @param locale for tests, the browser's otherwise
 */
export function formatLastModified(value: string | Date, now = new Date(), locale?: string): string {
  const date = new Date(value);
  const time = date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const days = calendarDaysBetween(date, now);

  if (days === 0) return `Today ${time}`;
  if (days === 1) return `Yesterday ${time}`;
  if (date.getFullYear() === now.getFullYear()) {
    return `${date.toLocaleDateString(locale, { day: 'numeric', month: 'short' })} ${time}`;
  }
  return date.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** whole days on the calendar from one date to a later one, in local time */
function calendarDaysBetween(from: Date, to: Date): number {
  const startOf = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  // a day with a daylight saving change is not 24 hours long
  return Math.round((startOf(to) - startOf(from)) / 86_400_000);
}
