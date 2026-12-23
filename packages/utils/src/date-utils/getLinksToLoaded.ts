import type { EntryId, MaybeString, OntimeEntry, OntimeEvent } from 'ontime-types';
import { isOntimeEvent, isPlayableEvent } from 'ontime-types';

export type LinkToLoaded = {
  totalGap: number; // gaps accumulated since the loaded event
  overlapPush: number; // how late overlaps push the event, even when the loaded event is on time
  isLinkedToLoaded: boolean; // whether an unbroken link chain reaches back to the loaded event
};

/**
 * Walks the playable events from the loaded event, accumulating gaps and following the link chain
 * - the order may hold any entries, only playable events after the loaded one are walked
 * - a countToEnd event ends on its planned time: it breaks the chain and gives its duration back as gap
 * - gaps are measured between delayed times, since the runtime offset is: a delay uses up the gap after it, and
 *   a delay absorbed by a countToEnd event gives back only the part of its duration it did not use
 * - a gap only makes up for the overlaps before it, never for the ones after it: overlapPush carries what is left
 * - the loaded event's own countToEnd is already accounted for in the runtime offset
 * - with nothing loaded, every playable event is walked and none is linked
 * @returns the loaded event and each playable event after it
 */
export function getLinksToLoaded(
  entries: Readonly<Record<EntryId, OntimeEntry>>,
  order: readonly EntryId[],
  loadedId: MaybeString,
): Map<EntryId, LinkToLoaded> {
  const links = new Map<EntryId, LinkToLoaded>();
  const loadedIndex = loadedId === null ? -1 : order.indexOf(loadedId);
  if (loadedId !== null && loadedIndex === -1) {
    return links;
  }

  let totalGap = 0;
  let overlapPush = 0;
  let isLinkedToLoaded = loadedId !== null;
  let previousCountToEndDuration: number | null = null;
  // the delay of the previous event, since the gap between delayed times is the planned gap plus the change in delay
  let previousDelay = 0;
  let previousContainedBy = 0;

  if (loadedId !== null) {
    const loaded = entries[loadedId];
    // a loaded countToEnd event ends on its deadline, a delay does not move it
    previousDelay = isOntimeEvent(loaded) && !loaded.countToEnd ? (loaded.delay ?? 0) : 0;
    previousContainedBy = isOntimeEvent(loaded) ? getContainedBy(loaded) : 0;
    links.set(loadedId, { totalGap, overlapPush, isLinkedToLoaded });
  }

  for (let i = loadedIndex + 1; i < order.length; i++) {
    const entry = entries[order[i]];
    if (!isOntimeEvent(entry) || !isPlayableEvent(entry)) {
      continue;
    }

    const delay = entry.delay ?? 0;
    const gap = entry.gap + previousContainedBy;
    const isPreviousLinkedToLoaded = isLinkedToLoaded;
    if (previousCountToEndDuration !== null) {
      // the previous event ends on its deadline whatever its delay, so it only gives back the time it was not delayed
      const gapFromDeadline = gap + delay;
      const gapFromStart = gapFromDeadline + (previousCountToEndDuration - previousDelay);
      totalGap += gapFromStart;
      overlapPush = Math.max(0, overlapPush - gapFromStart, -gapFromDeadline);
      isLinkedToLoaded = false;
    } else {
      const gapFromPrevious = gap + (delay - previousDelay);
      totalGap += gapFromPrevious;
      isLinkedToLoaded = isLinkedToLoaded && entry.linkStart;
      // an overlap with the chain depends on when the chain ends, which only the offset knows
      overlapPush = isPreviousLinkedToLoaded ? 0 : Math.max(0, overlapPush - gapFromPrevious);
    }

    previousCountToEndDuration = entry.countToEnd ? entry.duration : null;
    previousDelay = delay;
    previousContainedBy = getContainedBy(entry);
    links.set(entry.id, { totalGap, overlapPush, isLinkedToLoaded });
  }

  return links;
}

/**
 * Time from the end of an event to the end of a longer event which contains it, 0 if there is none
 * The gap of the next event is measured from the longer event, but playback goes on from the contained one
 */
function getContainedBy(event: Pick<OntimeEvent, 'gap' | 'duration'>): number {
  return Math.max(0, -(event.gap + event.duration));
}
