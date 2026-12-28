import {
  EntryId,
  OntimeEvent,
  PlayableEvent,
  RundownEntries,
  PatchWithId,
  isOntimeEvent,
  isPlayableEvent,
} from 'ontime-types';
import {
  calculateDuration,
  calculateEnd,
  checkIsNextDay,
  dayInMs,
  isNewLatest,
  maxDuration,
  placeWithChange,
} from 'ontime-utils';

type TimingPatch = PatchWithId<OntimeEvent>;

/** The ways to remove a gap or overlap, null for those which would not work */
export interface TimingFixes {
  /** the event before ends when this one starts */
  resizePrevious: TimingPatch | null;
  /** the event starts when the one before it ends, its length stays */
  start: TimingPatch | null;
  /** as start, and keeps following the event before */
  link: TimingPatch | null;
  /** names the event before by its number and title, which is not always the row above */
  previousName: string;
}

export const noFixes: TimingFixes = { resizePrevious: null, start: null, link: null, previousName: '' };

/**
 * The ways to remove the gap or overlap before an event
 * A new day is a break and not a gap, bringing its first event back would put it on the day before
 */
export function getTimingFixes(
  id: EntryId,
  entries: RundownEntries,
  flatOrder: EntryId[],
  loadedId: EntryId | null,
): TimingFixes {
  const event = entries[id];
  if (!isOntimeEvent(event) || !isPlayableEvent(event)) return noFixes;
  const { previous, latest } = getEventsBefore(id, entries, flatOrder);
  if (!previous || !latest || checkIsNextDay(event, latest)) return noFixes;

  const check = (patch: TimingPatch | null) =>
    patch && placeWithChange(patch, entries, flatOrder)?.[id].gap === 0 ? patch : null;
  const start = getStartPatch(event, latest);
  // the length of the loaded event is the running timer, and the end of a count to end event is a deadline
  // an event which goes on after this one has ended is meant to run beside it
  const canResize =
    previous.id === latest.id && latest.id !== loadedId && !latest.countToEnd && getEnd(latest) <= getEnd(event);
  return {
    resizePrevious: canResize ? check(getResizePatch(event, latest)) : null,
    start: check(start),
    link: check(start && { ...start, linkStart: true }),
    previousName: getEventName(previous, entries, flatOrder),
  };
}

/** The playable event right before, and the one which ends last: the gap is measured from the second */
function getEventsBefore(id: EntryId, entries: RundownEntries, flatOrder: EntryId[]) {
  let previous: PlayableEvent | null = null;
  let latest: PlayableEvent | null = null;
  for (const entryId of flatOrder) {
    if (entryId === id) break;
    const entry = entries[entryId];
    if (!isOntimeEvent(entry) || !isPlayableEvent(entry)) continue;
    previous = entry;
    if (isNewLatest(entry, latest)) latest = entry;
  }
  return { previous, latest };
}

/** The number is the one of the row, which counts skipped events */
function getEventName({ id, title }: OntimeEvent, entries: RundownEntries, flatOrder: EntryId[]): string {
  const eventIndex = flatOrder.slice(0, flatOrder.indexOf(id) + 1).filter((id) => isOntimeEvent(entries[id])).length;
  return title ? `${eventIndex} · ${title}` : String(eventIndex);
}

function getEnd({ timeStart, duration, dayOffset }: OntimeEvent): number {
  return timeStart + duration + dayOffset * dayInMs;
}

function getStartPatch(event: OntimeEvent, latest: OntimeEvent): TimingPatch | null {
  const { id, timeStrategy, countToEnd } = event;
  // the end of a count to end event is a deadline, which the overlap may cover
  if (countToEnd && event.duration + event.gap <= 0) return null;
  const timeStart = latest.timeEnd;
  const duration = countToEnd ? calculateDuration(timeStart, event.timeEnd) : event.duration;
  const timeEnd = countToEnd ? event.timeEnd : calculateEnd(timeStart, duration);
  return { id, timeStart, timeEnd, duration, timeStrategy, linkStart: false };
}

function getResizePatch(event: OntimeEvent, latest: OntimeEvent): TimingPatch | null {
  const { id, timeStrategy } = latest;
  const duration = latest.duration + event.gap;
  return duration > 0 && duration <= maxDuration ? { id, timeEnd: event.timeStart, duration, timeStrategy } : null;
}
