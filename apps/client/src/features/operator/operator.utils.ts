import {
  CustomField,
  CustomFieldKey,
  EntryCustomFields,
  OntimeGroup,
  PlayableEvent,
  RundownEntries,
  isOntimeEvent,
  isPlayableEvent,
} from 'ontime-types';
import { dayInMs, getDelayedEnd, getDelayedStart } from 'ontime-utils';

import type { Subscribed } from './operator.types';

/**
 * Resolves the subscribed keys to their fields once, skipping fields which no longer exist
 */
export function getSubscribedFields(
  subscriptions: string[],
  fieldsByKey: ReadonlyMap<CustomFieldKey, CustomField>,
): CustomField[] {
  return subscriptions.flatMap((key) => fieldsByKey.get(key) ?? []);
}

/** The subscribed fields with their values in an event */
export function getSubscribedData(custom: EntryCustomFields, subscribedFields: CustomField[]): Subscribed {
  return subscribedFields.map((field) => ({
    id: field.key,
    label: field.label,
    colour: field.colour,
    value: custom[field.key],
    field,
  }));
}

/**
 * When a group happens, from its first start to its latest end with any delays inside it
 */
export function getGroupTimes(group: OntimeGroup, entries: RundownEntries) {
  let first: PlayableEvent | null = null;
  let last: PlayableEvent | null = null;
  let latestEnd = -Infinity;

  for (const id of group.entries) {
    const entry = entries[id];
    if (!isOntimeEvent(entry) || !isPlayableEvent(entry)) continue;
    first ??= entry;
    // counted over days, as the end of an event is a time of day
    const end = entry.dayOffset * dayInMs + entry.timeStart + entry.duration + (entry.countToEnd ? 0 : entry.delay);
    if (end >= latestEnd) {
      latestEnd = end;
      last = entry;
    }
  }

  if (!first || !last) {
    return { timeStart: group.timeStart, timeEnd: group.timeEnd, isDelayed: false };
  }

  return {
    timeStart: getDelayedStart(first),
    timeEnd: getDelayedEnd(last),
    isDelayed: first.delay !== 0 || last.delay !== 0,
  };
}
