import type { OntimeEvent } from 'ontime-types';

/**
 * How much of the delay before an event moves its start, and how much is left for the events after it
 * - a gap absorbs a delay up to the length of the gap, and never brings an early start back to plan
 * - a count to end event keeps its deadline: it starts at most on it, and only what is over its duration is left
 */
export function absorbDelay(
  totalDelay: number,
  event: Pick<OntimeEvent, 'gap' | 'countToEnd' | 'duration'>,
): { delay: number; remaining: number } {
  const delay = totalDelay > 0 && event.gap > 0 ? Math.max(totalDelay - event.gap, 0) : totalDelay;
  if (event.countToEnd) {
    return { delay: Math.min(delay, event.duration), remaining: Math.max(delay - event.duration, 0) };
  }
  return { delay, remaining: delay };
}
