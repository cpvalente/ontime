import {
  CustomField,
  CustomFieldKey,
  CustomFields,
  DatabaseModel,
  Day,
  EntryId,
  OntimeEntry,
  PlayableEvent,
  ProjectRundowns,
  Rundown,
  RundownEntries,
  isOntimeDelay,
  isOntimeEvent,
  isOntimeGroup,
  isOntimeMilestone,
  isPlayableEvent,
} from 'ontime-types';
import {
  createDelay,
  createEvent,
  createGroup,
  createMilestone,
  getCustomFieldsByKey,
  generateId,
  getLinkedTimes,
  getTimeFrom,
  isNewLatest,
  isObjectEmpty,
} from 'ontime-utils';

import { makeNewRundown } from '../../models/dataModel.js';
import type { ErrorEmitter } from '../../utils/parserUtils.js';
import { RundownMetadata } from './rundown.types.js';
import { calculateDayOffset, cleanupCustomFields, cloneEntryData, isCueAfterMidnight } from './rundown.utils.js';

/**
 * Parse a rundowns object along with the project custom fields
 * Returns a default rundown if none exists
 */
export function parseRundowns(
  data: Partial<DatabaseModel>,
  parsedCustomFields: Readonly<CustomFields>,
  emitError?: ErrorEmitter,
): ProjectRundowns {
  // ensure there is always a rundown to import
  // this is important since the rest of the app assumes this exist
  if (!data.rundowns || isObjectEmpty(data.rundowns)) {
    emitError?.('No data found to import');
    const defaultRundown = makeNewRundown();
    return {
      [defaultRundown.id]: defaultRundown,
    };
  }

  const parsedRundowns: ProjectRundowns = {};
  const iterableRundownsIds = Object.keys(data.rundowns);

  // parse all the rundowns individually
  for (const id of iterableRundownsIds) {
    const rundown = data.rundowns[id];
    const parsedRundown = parseRundown(rundown, parsedCustomFields, emitError);
    parsedRundowns[parsedRundown.id] = parsedRundown;
  }

  return parsedRundowns;
}

/** A change the parser made to an entry while repairing a rundown */
export type RundownRepair = {
  entryId: string;
  message: string;
};

/**
 * Parses and validates a single project rundown along with given project custom fields
 * Reports each repair made to the rundown through the error emitter
 */
export function parseRundown(
  rundown: Rundown,
  parsedCustomFields: Readonly<CustomFields>,
  emitError?: ErrorEmitter,
): Rundown {
  const { rundown: parsedRundown, repairs } = repairRundown(rundown, parsedCustomFields);
  for (const repair of repairs) {
    emitError?.(`${repair.message}: ${repair.entryId}`);
  }
  return parsedRundown;
}

/**
 * Builds a valid rundown from a given one, without reporting
 * Returns the repaired rundown along with the repairs made to its entries
 */
export function repairRundown(
  rundown: Rundown,
  parsedCustomFields: Readonly<CustomFields>,
): { rundown: Rundown; repairs: RundownRepair[] } {
  const knownFields = getCustomFieldsByKey(parsedCustomFields);
  const parsedRundown: Rundown = {
    id: rundown.id || generateId(),
    // Preserve existing names; title validation applies when creating or renaming a rundown.
    title: typeof rundown.title === 'string' ? rundown.title : 'untitled',
    entries: {},
    order: [],
    flatOrder: [],
    revision: rundown.revision ?? 1,
  };
  const repairs: RundownRepair[] = [];
  // entries referenced from the order, or from a group in it
  const visited = new Set<string>();

  let eventIndex = 0;

  for (let i = 0; i < rundown.order.length; i++) {
    const entryId = rundown.order[i];
    const event = rundown.entries[entryId];
    visited.add(String(entryId));

    if (!event) {
      repairs.push({ entryId, message: 'Could not find referenced event, skipping' });
      continue;
    }

    // an entry has one place in the rundown, the first one found
    if (Object.hasOwn(parsedRundown.entries, entryId) || Object.hasOwn(parsedRundown.entries, event.id)) {
      repairs.push({ entryId, message: 'ID collision on event import, skipping' });
      continue;
    }

    const id = entryId;
    let newEvent: OntimeEntry | null;
    const nestedEntryIds: string[] = [];

    if (isOntimeEvent(event)) {
      newEvent = createEvent(event, eventIndex);
      // skip if event is invalid
      if (newEvent == null) {
        repairs.push({ entryId, message: 'Skipping event without payload' });
        continue;
      }

      newEvent.revision = parseRevision(event.revision);
      cleanupCustomFields(newEvent.custom, knownFields);
      eventIndex += 1;
    } else if (isOntimeDelay(event)) {
      newEvent = createDelay({ duration: event.duration, id });
    } else if (isOntimeMilestone(event)) {
      newEvent = createMilestone({ ...event, id });
      newEvent.revision = parseRevision(event.revision);
      cleanupCustomFields(newEvent.custom, knownFields);
    } else if (isOntimeGroup(event)) {
      for (let i = 0; i < event.entries.length; i++) {
        const nestedEventId = event.entries[i];
        const nestedEvent = rundown.entries[nestedEventId];
        visited.add(String(nestedEventId));
        if (Object.hasOwn(parsedRundown.entries, nestedEventId)) {
          repairs.push({ entryId: nestedEventId, message: 'ID collision on event import, skipping' });
          continue;
        }
        let newNestedEvent: OntimeEntry | null = null;

        if (isOntimeEvent(nestedEvent)) {
          newNestedEvent = createEvent(nestedEvent, eventIndex);

          // skip if event is invalid
          if (newNestedEvent == null) {
            repairs.push({ entryId: nestedEventId, message: 'Skipping event without payload' });
            continue;
          }

          newNestedEvent.parent = event.id;
          newNestedEvent.revision = parseRevision(nestedEvent.revision);
          cleanupCustomFields(newNestedEvent.custom, knownFields);
          eventIndex += 1;
        } else if (isOntimeDelay(nestedEvent)) {
          newNestedEvent = createDelay({ duration: nestedEvent.duration, id: nestedEventId });
          newNestedEvent.parent = event.id;
        } else if (isOntimeMilestone(nestedEvent)) {
          newNestedEvent = createMilestone({ ...nestedEvent, id: nestedEventId });
          newNestedEvent.parent = event.id;
          newNestedEvent.revision = parseRevision(nestedEvent.revision);
          cleanupCustomFields(newNestedEvent.custom, knownFields);
        } else {
          repairs.push({ entryId: nestedEventId, message: describeDroppedNestedEntry(nestedEvent, id) });
        }

        if (newNestedEvent) {
          nestedEntryIds.push(nestedEventId);
          parsedRundown.entries[nestedEventId] = newNestedEvent;
        }
      }

      newEvent = createGroup({ ...structuredClone(event), id });
      newEvent.revision = parseRevision(event.revision);
      // a group lists only the entries parsed into it
      newEvent.entries = nestedEntryIds;
      // ensure custom fields are valid
      cleanupCustomFields(newEvent.custom, knownFields);
    } else {
      repairs.push({ entryId, message: 'Unknown event type, skipping' });
      continue;
    }

    if (newEvent) {
      parsedRundown.entries[id] = newEvent;
      parsedRundown.order.push(id);
      parsedRundown.flatOrder.push(id);
      parsedRundown.flatOrder.push(...nestedEntryIds);
    }
  }

  for (const entryId of Object.keys(rundown.entries ?? {})) {
    if (!visited.has(entryId)) {
      repairs.push({ entryId, message: 'Entry is not reachable from the rundown order, skipping' });
    }
  }

  return { rundown: parsedRundown, repairs };
}

/** A stored revision, an invalid one starts from 0 */
export function parseRevision(revision: unknown): number {
  return typeof revision === 'number' && Number.isInteger(revision) && revision >= 0 ? revision : 0;
}

/** Explains why an entry listed in a group was left out of it */
function describeDroppedNestedEntry(nestedEntry: OntimeEntry | undefined, groupId: EntryId): string {
  if (!nestedEntry) {
    return `Could not find referenced event in group ${groupId}, skipping`;
  }
  if (isOntimeGroup(nestedEntry)) {
    return `Groups cannot be nested, removing from group ${groupId}`;
  }
  return `Unknown event type in group ${groupId}, skipping`;
}

export type ProcessedRundownMetadata = RundownMetadata & {
  entries: RundownEntries;
  order: EntryId[];
  previousEvent: PlayableEvent | null; // The playableEvent from the previous iteration
  previousTimedEvent: PlayableEvent | null; // The last playableEvent with a duration, days are counted from it
  latestEvent: PlayableEvent | null; // The playableEvent most forwards in time processed so far
  previousEntry: OntimeEntry | null; // The entry processed in the previous iteration
  assignedCustomFields: Record<CustomFieldKey, string[]>; // Custom fields assigned to events
};

/**
 * Factory function to create a rundown metadata processor
 *
 * @param customFields project custom fields used to sanitise entries
 * @param options.mutate when true, entries are mutated in place rather than cloned.
 *                      Callers must own (or have already cloned) the input rundown.
 * @returns process() - processes entries in order | getMetadata() returns the accumulated metadata
 */
export function makeRundownMetadata(customFields: Readonly<CustomFields>, options?: { mutate?: boolean }) {
  const mutate = options?.mutate ?? false;
  const knownFields = getCustomFieldsByKey(customFields);
  const rundownMeta: ProcessedRundownMetadata = {
    totalDelay: 0,
    totalDuration: 0,
    totalDays: 0,
    firstStart: null,
    lastEnd: null,

    assignedCustomFields: {},
    playableEventOrder: [],
    timedEventOrder: [],
    flatEntryOrder: [],
    flags: [],

    entries: {},
    order: [],
    previousEvent: null,
    previousTimedEvent: null,
    latestEvent: null,
    previousEntry: null,
  };

  function process<T extends OntimeEntry>(entry: T, childOfGroup: EntryId | null): T {
    return processEntry(rundownMeta, knownFields, mutate ? entry : cloneEntryData(entry), childOfGroup);
  }

  function getMetadata(): ProcessedRundownMetadata {
    return rundownMeta;
  }

  return { process, getMetadata };
}

/**
 * Processes a single entry, mutating both `entry` and `rundownMetadata` in place.
 * Returns the same `entry` reference for caller convenience.
 */
function processEntry<T extends OntimeEntry>(
  rundownMetadata: ProcessedRundownMetadata,
  knownCustomFields: ReadonlyMap<CustomFieldKey, CustomField>,
  entry: T,
  childOfGroup: EntryId | null,
): T {
  rundownMetadata.flatEntryOrder.push(entry.id);
  if (!isOntimeGroup(entry)) {
    entry.parent = childOfGroup;
  }
  // values of fields the project does not have, and empty values, are dropped as loading would
  if ('custom' in entry) {
    cleanupCustomFields(entry.custom, knownCustomFields);
  }

  if (isOntimeEvent(entry)) {
    rundownMetadata.timedEventOrder.push(entry.id);

    /**
     * 1.Checks that link can be established (ie, events exist and are valid)
     * and populates the time data from link
     * The linked event is always the previous playable event
     * If no previous event exists, the link is removed
     */
    if (entry.linkStart) {
      if (rundownMetadata.previousEvent) {
        const timePatch = getLinkedTimes(entry, rundownMetadata.previousEvent);
        entry.timeStart = timePatch.timeStart;
        entry.timeEnd = timePatch.timeEnd;
        entry.duration = timePatch.duration;
      } else {
        entry.linkStart = false;
      }
    }

    /*
     * we initialise data so that is not calculated for skipped events
     * consider especially the day offset, while skipped events have no
     * day offset, we match it to the previous element to avoid
     * pushing confusing data to the UI
     */
    entry.dayOffset = (rundownMetadata.previousEvent?.dayOffset ?? 0) as Day;
    entry.delay = 0;
    entry.gap = 0;

    // update rundown metadata, it only concerns playable events
    if (isPlayableEvent(entry)) {
      // events without a duration never move the day, so days are counted from the last event with one
      const { totalDays, previousTimedEvent, latestEvent } = rundownMetadata;
      rundownMetadata.totalDays += calculateDayOffset(entry, previousTimedEvent);
      entry.dayOffset = rundownMetadata.totalDays as Day;
      if (isCueAfterMidnight(entry, totalDays, previousTimedEvent, latestEvent)) entry.dayOffset++;
      rundownMetadata.playableEventOrder.push(entry.id);

      // first start is always the first event
      if (rundownMetadata.firstStart === null) {
        rundownMetadata.firstStart = entry.timeStart;
      }

      // check if event is flagged
      if (entry.flag) {
        rundownMetadata.flags.push(entry.id);
      }

      entry.gap = getTimeFrom(entry, rundownMetadata.latestEvent);

      if (entry.gap === 0) {
        // event starts on previous finish, we add its duration
        rundownMetadata.totalDuration += entry.duration;
      } else if (entry.gap > 0) {
        // event has a gap, we add the gap and the duration
        rundownMetadata.totalDuration += entry.gap + entry.duration;
      } else {
        // there is an overlap, we remove the overlap from the duration
        // ensuring that the sum is not negative (ie: fully overlapped events)
        // NOTE: we add the gap since it is a negative number
        rundownMetadata.totalDuration += Math.max(entry.duration + entry.gap, 0);
      }

      // remove eventual gaps from the accumulated delay
      // we only affect positive delays (time forwards)
      if (rundownMetadata.totalDelay > 0 && entry.gap > 0) {
        let correctedDelay = 0;
        // we need to separate the delay that is accumulated from one that may exist after the gap
        if (isOntimeDelay(rundownMetadata.previousEntry)) {
          correctedDelay = rundownMetadata.previousEntry.duration;
          rundownMetadata.totalDelay -= correctedDelay;
        }
        rundownMetadata.totalDelay = Math.max(rundownMetadata.totalDelay - entry.gap, 0);
        rundownMetadata.totalDelay += correctedDelay;
      }

      // current event delay is the current accumulated delay
      // a count to end event cannot start after its deadline, so it is delayed by at most its duration
      entry.delay = entry.countToEnd
        ? Math.min(rundownMetadata.totalDelay, entry.duration)
        : rundownMetadata.totalDelay;

      // a count to end event ends on its deadline whatever its start, so it absorbs the delay
      // only a delay longer than the event reaches the events after it
      if (entry.countToEnd) {
        rundownMetadata.totalDelay = Math.max(rundownMetadata.totalDelay - entry.duration, 0);
      }

      // assign data for next iteration
      rundownMetadata.previousEvent = entry;
      if (entry.duration !== 0) {
        rundownMetadata.previousTimedEvent = entry;
      }

      // lastEntry is the event with the latest end time
      if (isNewLatest(entry, rundownMetadata.latestEvent)) {
        rundownMetadata.latestEvent = entry;
        rundownMetadata.lastEnd = entry.timeEnd;
      }
    }
  } else if (isOntimeDelay(entry)) {
    // !!! this must happen after handling the links
    rundownMetadata.totalDelay += entry.duration;
  }

  if (!childOfGroup) {
    rundownMetadata.order.push(entry.id);
  }
  rundownMetadata.entries[entry.id] = entry;
  rundownMetadata.previousEntry = entry;

  return entry;
}
