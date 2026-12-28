import {
  CustomField,
  CustomFieldKey,
  MaybeString,
  OntimeEvent,
  OntimeGroup,
  PlayableEvent,
  RundownEntries,
  isOntimeEvent,
  isPlayableEvent,
} from 'ontime-types';
import { dayInMs, getDelayedEnd, getDelayedStart } from 'ontime-utils';

import { getMainText, getPropertyValue } from '../../views/common/viewUtils';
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

export function getEventData(
  event: OntimeEvent,
  main: MaybeString,
  secondary: MaybeString,
  subscribedFields: CustomField[],
  entries: RundownEntries,
) {
  const mainField = getMainText(event, main) ?? '';
  const secondaryField = getPropertyValue(event, secondary, entries) ?? '';

  const subscribedData: Subscribed = subscribedFields.map((field) => ({
    id: field.key,
    label: field.label,
    colour: field.colour,
    value: event.custom[field.key],
    field,
  }));

  return { mainField, secondaryField, subscribedData };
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
