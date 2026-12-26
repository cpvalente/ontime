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
import { getDelayedEnd, getDelayedStart } from 'ontime-utils';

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
 * When a group happens, from its first to its last event with any delays inside it
 */
export function getGroupTimes(group: OntimeGroup, entries: RundownEntries) {
  const events = group.entries
    .map((id) => entries[id])
    .filter((entry): entry is PlayableEvent => isOntimeEvent(entry) && isPlayableEvent(entry));
  const first = events.at(0);
  const last = events.at(-1);
  if (!first || !last) {
    return { timeStart: group.timeStart, timeEnd: group.timeEnd, isDelayed: false };
  }

  return {
    timeStart: getDelayedStart(first),
    timeEnd: getDelayedEnd(last),
    isDelayed: first.delay !== 0 || last.delay !== 0,
  };
}
