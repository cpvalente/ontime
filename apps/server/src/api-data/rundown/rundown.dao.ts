/**
 * This module handles interfacing with the stored rundown
 * Additionally it provides a transaction-like interface on a caching layer
 *
 * The mutation functions mutate the rundown in place
 * This is to simplify the logic and avoid multiple copies of the objects
 *
 * The mutations assume that the data has been validated
 * - in shape
 * - in domain
 */

import {
  CustomField,
  CustomFieldKey,
  CustomFieldPatch,
  CustomFields,
  EntryId,
  InsertOptions,
  isOntimeDelay,
  isOntimeEvent,
  isOntimeGroup,
  isPlayableEvent,
  OntimeDelay,
  OntimeEntry,
  OntimeEvent,
  OntimeMilestone,
  OntimeGroup,
  PatchWithId,
  PlayableEvent,
  Rundown,
} from 'ontime-types';
import {
  addToRundown,
  calculateDuration,
  createGroup,
  customFieldLabelToKey,
  dayInMs,
  getDelayedStart,
  getInsertAfterId,
  insertAtIndex,
  sortCustomFields,
  swapEventData,
} from 'ontime-utils';
import type { DeepReadonly } from 'ts-essentials';

import { getDataProvider } from '../../classes/data-provider/DataProvider.js';
import { consoleError } from '../../utils/console.js';
import { mergeCustomFieldList } from '../custom-fields/customFields.utils.js';
import { EntryNotFoundError, InvalidEntryOperationError, RundownNotFoundError } from './rundown.errors.js';
import { ProcessedRundownMetadata, makeRundownMetadata, placeEvent, startPosition } from './rundown.parser.js';
import type { RundownMetadata } from './rundown.types.js';
import {
  applyPatchToEntry,
  cloneRundown,
  cloneSimpleRundownEntry,
  deleteById,
  getUniqueId,
  IncrementNumber,
  makeDeepClone,
} from './rundown.utils.js';

/**
 * The currently loaded rundown in cache.
 *
 * Reassigned - never mutated in place - when a different rundown is loaded: the persistence
 * layer stores this object by reference, so repurposing it for another rundown would rewrite
 * the previously loaded rundown's stored record. Mutating it in place while it represents the
 * same rundown (ie. from commit) is intended, and is what keeps the stored record current.
 * Its entries, however, must be a new object on every commit or load: readers key on it to
 * detect a change (eg: the rundown router's shared response).
 */
let cachedRundown: Rundown = {
  id: '',
  title: '',
  order: [],
  flatOrder: [],
  entries: {},
  revision: 0,
};

let rundownMetadata: RundownMetadata = {
  totalDelay: 0,
  totalDuration: 0,
  totalDays: 0,
  firstStart: null,
  lastEnd: null,

  playableEventOrder: [],
  timedEventOrder: [],
  flatEntryOrder: [],
  flags: [],
};

/**
 * The custom fields that are used in the project
 * Not unique to the loaded rundown
 */
let projectCustomFields: CustomFields = [];

export const getCurrentRundown = (): Readonly<Rundown> => cachedRundown;
export const getCurrentRundownId = (): string => cachedRundown.id;
export const getRundownMetadata = (): Readonly<RundownMetadata> => rundownMetadata;
export const getProjectCustomFields = (): Readonly<CustomFields> => projectCustomFields;
export const getEntryWithId = (entryId: EntryId): OntimeEntry | undefined => cachedRundown.entries[entryId];

/**
 * @param R the type callers see for `rundown` - a plain, mutable `Rundown` when the
 * transaction was opened with `mutableRundown: true`, otherwise a `DeepReadonly<Rundown>`
 * so that accidentally mutating an entry (or an order array) on a non-mutable transaction
 * - which would silently corrupt the live cache without going through commit() - is a
 * compile-time error instead of a runtime bug.
 */
type Transaction<R> = {
  customFields: CustomFields;
  rundown: R;

  commit: () => Promise<{
    rundown: Readonly<Rundown>;
    rundownMetadata: Readonly<RundownMetadata> | null;
    customFields: Readonly<CustomFields>;
    revision: Readonly<number>;
  }>;
};

/**
 * Reads a rundown from the project data
 * @throws RundownNotFoundError if the rundown does not exist
 */
export function getStoredRundown(rundownId: string): Readonly<Rundown> {
  const dataProvider = getDataProvider();
  if (!Object.hasOwn(dataProvider.getProjectRundowns(), rundownId)) {
    throw new RundownNotFoundError(rundownId);
  }
  return dataProvider.getRundown(rundownId);
}

type TransactionOptions = {
  mutableRundown?: boolean;
  mutableCustomFields?: boolean;
  /**
   * Target rundown ID. Defaults to the loaded rundown.
   * When targeting a non-loaded ("background") rundown, the cache and runtime
   * metadata are bypassed — the rundown is read from disk and persisted directly.
   */
  rundownId?: string;
};

export function createTransaction(options: TransactionOptions & { mutableRundown: true }): Transaction<Rundown>;
export function createTransaction(
  options: TransactionOptions & { mutableRundown?: false },
): Transaction<DeepReadonly<Rundown>>;
export function createTransaction(
  options: TransactionOptions,
): Transaction<Rundown> | Transaction<DeepReadonly<Rundown>> {
  const targetId = options.rundownId ?? cachedRundown.id;
  const isLoaded = targetId === cachedRundown.id;
  const sourceRundown: Rundown = isLoaded ? cachedRundown : (getStoredRundown(targetId) as Rundown);
  const rundown = options.mutableRundown ? cloneRundown(sourceRundown) : sourceRundown;
  const customFields = options.mutableCustomFields ? structuredClone(projectCustomFields) : projectCustomFields;

  /**
   * Applies a mutated rundown to its persistence target, processing it
   */
  async function commit() {
    const writes: Promise<unknown>[] = [];
    // the rundown is processed against the custom fields of the same commit, eg: values of a renamed field
    const committedCustomFields = options.mutableCustomFields ? customFields : projectCustomFields;
    let committedRundown: Readonly<Rundown> = isLoaded ? cachedRundown : rundown;
    let committedMetadata: RundownMetadata | null = isLoaded ? rundownMetadata : null;
    let committedRevision: number = sourceRundown.revision;

    // if the rundown is mutable we persist the changes
    if (options.mutableRundown) {
      if (isLoaded) {
        // update fields which are agnostic of whether the rundown is processed
        cachedRundown.revision = cachedRundown.revision + 1;
        cachedRundown.title = rundown.title;

        const processedData = processRundown(rundown, committedCustomFields, { mutate: true });
        // update the cache values
        // eslint-disable-next-line @typescript-eslint/no-unused-vars -- we are not interested in the iteration data
        const { previousEvent, latestEvent, entries, order, ...metadata } = processedData;

        cachedRundown.entries = entries;
        cachedRundown.order = order;
        cachedRundown.flatOrder = metadata.flatEntryOrder;
        rundownMetadata = metadata;

        // persist after all mutations are applied
        writes.push(getDataProvider().setRundown(cachedRundown.id, cachedRundown));
        committedRundown = cachedRundown;
        committedMetadata = rundownMetadata;
        committedRevision = cachedRundown.revision;
      } else {
        // background rundown: persist directly, no runtime metadata
        rundown.revision = rundown.revision + 1;
        const processedData = processRundown(rundown, committedCustomFields, { mutate: true });
        rundown.entries = processedData.entries;
        rundown.order = processedData.order;
        rundown.flatOrder = processedData.flatEntryOrder;
        writes.push(getDataProvider().setRundown(targetId, rundown));
        committedRundown = rundown;
        committedRevision = rundown.revision;
      }
    }

    // if the customFields are mutable we persist the changes
    if (options.mutableCustomFields) {
      projectCustomFields = customFields;

      // persist after reassignment
      writes.push(getDataProvider().setCustomFields(projectCustomFields));
    }

    // Setters assign synchronously: publish the whole transaction before another mutation can start.
    await Promise.all(writes);

    return {
      rundown: committedRundown,
      rundownMetadata: committedMetadata,
      customFields: projectCustomFields,
      revision: committedRevision,
    };
  }

  return {
    customFields,
    rundown,
    commit,
  };
}

/**
 * Applies a patch of changes to an existing entry
 */
function edit(rundown: Rundown, patch: PatchWithId): OntimeEntry {
  const entry = rundown.entries[patch.id];
  if (!entry) {
    throw new EntryNotFoundError(`Entry with id ${patch.id} not found`);
  }

  // apply the patch and replace the entry
  const newEntry = applyPatchToEntry(entry, patch);
  rundown.entries[entry.id] = newEntry;
  return newEntry;
}

/**
 * Deletes an entry from the rundown
 * - if the entry is an ontime group, we delete it along with its children
 * - if the entry is inside a group, we delete it and remove the reference from the parent group
 */
function remove(rundown: Rundown, entry: OntimeEntry) {
  if (isOntimeGroup(entry)) {
    // for ontime groups, we need to iterate through the children and delete them
    for (let i = 0; i < entry.entries.length; i++) {
      const nestedEntryId = entry.entries[i];
      deleteEntry(nestedEntryId);
    }
  } else if (entry.parent) {
    // at this point, we are handling entries inside a group, so we need to remove the reference
    const parentGroup = rundown.entries[entry.parent];

    // eslint-disable-next-line no-unused-labels -- dev code path
    DEV: {
      if (parentGroup && !isOntimeGroup(parentGroup)) {
        consoleError(`Parent group with ID ${entry.parent} is not a valid Group`);
      }
    }

    if (parentGroup && isOntimeGroup(parentGroup)) {
      // we call a mutation to the parent event to remove the entry from the events
      const filteredEvents = deleteById(parentGroup.entries, entry.id);
      edit(rundown, { id: parentGroup.id, entries: filteredEvents });
    }
  }
  deleteEntry(entry.id);

  function deleteEntry(idToDelete: EntryId) {
    rundown.order = deleteById(rundown.order, idToDelete);
    delete rundown.entries[idToDelete];
  }
}

/**
 * Removes all entries from the rundown
 */
function removeAll(rundown: Rundown): Rundown {
  rundown.order = [];
  rundown.flatOrder = [];
  rundown.entries = {};

  return rundown;
}

/**
 * Reorders an entry in the rundown
 * Handle moving across order lists
 * @param order - 'before' | 'after' | 'insert' - where to add the entry, insert serves to add the entry into an empty group
 * @throws if the move would put a group inside a group
 */
function reorder(rundown: Rundown, eventFrom: OntimeEntry, eventTo: OntimeEntry, order: 'before' | 'after' | 'insert') {
  // handle moving across parents
  const fromParent: EntryId | null = (eventFrom as { parent?: EntryId })?.parent ?? null;
  const toParent = (() => {
    if (isOntimeGroup(eventTo)) {
      // Special case: if we're moving relative to our own parent group, remove from group
      if ('parent' in eventFrom && eventFrom.parent === eventTo.id) {
        return null;
      }
      if (order === 'insert') {
        return eventTo.id;
      }
      return null;
    }
    return eventTo.parent ?? null;
  })();

  // groups cannot be nested, wherever the move places them
  if (toParent !== null && isOntimeGroup(eventFrom)) {
    throw new InvalidEntryOperationError('Cannot move a group into a group');
  }

  // always update the parent when moving entries
  if ('parent' in eventFrom) {
    eventFrom.parent = toParent;
  }

  const sourceArray = fromParent === null ? rundown.order : (rundown.entries[fromParent] as OntimeGroup).entries;
  const destinationArray = toParent === null ? rundown.order : (rundown.entries[toParent] as OntimeGroup).entries;

  const fromIndex = sourceArray.indexOf(eventFrom.id);
  const toIndex = (() => {
    const baseIndex = destinationArray.indexOf(eventTo.id);
    if (order === 'before') {
      // When moving forward within the same array, removing the entry shifts the destination back
      if (sourceArray === destinationArray && fromIndex < baseIndex) {
        return baseIndex - 1;
      }
      return baseIndex;
    }
    if (order === 'after') {
      // When moving within the same array, we need to consider the source position
      if (sourceArray === destinationArray && fromIndex <= baseIndex) {
        return baseIndex;
      }
      return baseIndex + 1;
    }
    // for insert we add in the end of the array
    return destinationArray.length;
  })();

  // Remove from source array
  sourceArray.splice(fromIndex, 1);

  // Insert into destination array
  destinationArray.splice(toIndex, 0, eventFrom.id);
}

/**
 * Makes a delay part of the planned times, as if the rundown was flat
 * The crew was told the delayed times, so every event which plays keeps the start it was announced at
 * Mutates the given rundown
 * @throws if no planned start can keep an announced one, eg: at or before the start of the event above it,
 * which Ontime reads as the next day
 */
function applyDelay(rundown: Rundown, delay: OntimeDelay) {
  let withDelay = startPosition;
  let withoutDelay = startPosition;
  // days are counted from the first event, which may move over midnight
  let dayShift: number | null = null;

  for (const entryId of rundown.flatOrder) {
    const entry = rundown.entries[entryId];

    if (isOntimeDelay(entry)) {
      withDelay = { ...withDelay, totalDelay: withDelay.totalDelay + entry.duration };
      if (entry.id !== delay.id) {
        withoutDelay = { ...withoutDelay, totalDelay: withoutDelay.totalDelay + entry.duration };
      }
      continue;
    }

    if (!isOntimeEvent(entry)) continue;

    if (!isPlayableEvent(entry)) {
      // nobody was told its time, it follows the events around it
      const shift = withDelay.totalDelay - withoutDelay.totalDelay;
      if (shift !== 0)
        Object.assign(entry, moveStart(entry, entry.timeStart + shift), { revision: entry.revision + 1 });
      continue;
    }

    const announced = { ...entry };
    withDelay = placeEvent(withDelay, announced);
    const announcedStart = getDelayedStart(announced);
    const getDifference = (event: PlayableEvent) => getStartInRundown(event) - getStartInRundown(announced);

    // the other delays still move the event, unless there is a gap before it which absorbs them
    const planned = [
      entry,
      moveStart(entry, announcedStart - withoutDelay.totalDelay),
      moveStart(entry, announcedStart),
    ]
      .map((event) => ({ ...event }))
      .find((event) => {
        placeEvent(withoutDelay, event);
        // planned past its deadline, a count to end event would run until the next day
        if (getRunTime(event) !== getRunTime(announced)) return false;
        // the day of an event without a duration is only a guess, see isCueAfterMidnight()
        if (dayShift === null || entry.duration === 0) return getDifference(event) % dayInMs === 0;
        return getDifference(event) === dayShift;
      });
    if (!planned) {
      throw new InvalidEntryOperationError(
        `"${entry.title || entry.cue}" is announced at a time which does not fit after the events before it. Change the delay and try again.`,
      );
    }
    if (entry.duration !== 0) dayShift ??= getDifference(planned);

    // a link would bring the event back to the end of the one before it
    const { previousEvent } = withoutDelay;
    const linkStart = entry.linkStart && (previousEvent === null || planned.timeStart === previousEvent.timeEnd);
    if (planned.timeStart !== entry.timeStart || linkStart !== entry.linkStart) {
      Object.assign(entry, planned, { linkStart, revision: entry.revision + 1 });
    }
    withoutDelay = placeEvent(withoutDelay, entry);
  }
}

/** The delayed start of an event, counted from midnight of the first day */
function getStartInRundown(event: PlayableEvent): number {
  return event.dayOffset * dayInMs + getDelayedStart(event);
}

/** How long an event plays from its delayed start, a delay takes from the time to a deadline */
function getRunTime({ countToEnd, duration, delay }: PlayableEvent): number {
  return countToEnd ? duration - delay : duration;
}

/** An event with another start, which only a count to end event takes out of its duration */
function moveStart<T extends OntimeEvent>(event: T, newStart: number): T {
  const timeStart = normaliseTimeOfDay(newStart);
  // a skipped event never plays, so it has no deadline to keep
  if (event.countToEnd && !event.skip) {
    return { ...event, timeStart, duration: calculateDuration(timeStart, event.timeEnd) };
  }
  return { ...event, timeStart, timeEnd: normaliseTimeOfDay(timeStart + event.duration) };
}

/** A delay may move an event over midnight in either direction */
function normaliseTimeOfDay(time: number): number {
  return ((time % dayInMs) + dayInMs) % dayInMs;
}

/**
 * Swaps the data between two events
 * The schedule and metadata are preserved
 */
function swap(rundown: Rundown, eventFrom: OntimeEvent, eventTo: OntimeEvent) {
  const [newFrom, newTo] = swapEventData(eventFrom, eventTo);
  rundown.entries[eventFrom.id] = newFrom;
  rundown.entries[eventTo.id] = newTo;
}

/**
 * Inserts a clone of the given entry into the rundown
 * The source rundown holds the entry and, for a group, its nested entries
 */
function clone(
  rundown: Rundown,
  entry: OntimeEntry,
  options?: InsertOptions,
  source: Readonly<Rundown> = rundown,
): OntimeEntry {
  if (isOntimeGroup(entry)) {
    const { newGroup, nestedEntries } = makeDeepClone(entry, rundown, source);

    // insert all entries into the rundown
    rundown.entries[newGroup.id] = newGroup;
    for (let i = 0; i < nestedEntries.length; i++) {
      const nestedEntry = nestedEntries[i];
      rundown.entries[nestedEntry.id] = nestedEntry;
    }

    const position: { after: EntryId | null; before: EntryId | null } = (() => {
      if (options?.after === undefined && options?.before === undefined) {
        return { after: entry.id, before: null };
      }

      const after = getInsertAfterId(rundown, null, options.after, options.before);
      const before = options.before === true ? (after ?? null) : (options.before ?? null);
      return { after, before };
    })();

    const atIndex = (() => {
      if (position.before !== null) {
        return rundown.order.indexOf(position.before);
      }

      if (position.after !== null) {
        return rundown.order.indexOf(position.after) + 1;
      }

      return rundown.order.length;
    })();

    // we only need to insert the group, the nested entries will be resolved by the rundown engine
    rundown.order = insertAtIndex(atIndex, newGroup.id, rundown.order);

    return newGroup;
  } else {
    const clonedEntry = cloneSimpleRundownEntry(entry, getUniqueId(rundown));
    const parent = (() => {
      const referenceId = (() => {
        if (typeof options?.after === 'string') return options.after;
        if (typeof options?.before === 'string') return options.before;
        return undefined;
      })();

      // without an anchor the clone joins the group of its original, unless that is in another rundown
      const referenceEntry = referenceId ? rundown.entries[referenceId] : source === rundown ? entry : undefined;
      const parentId = referenceEntry && !isOntimeGroup(referenceEntry) ? referenceEntry.parent : null;
      if (parentId === null) return null;

      const maybeParent = rundown.entries[parentId];
      return isOntimeGroup(maybeParent) ? maybeParent : null;
    })();

    const position = (() => {
      // if no position is given, we add immediately after the element
      if (options?.after === undefined && options?.before === undefined) {
        return { after: entry.id, before: null };
      }

      const after = getInsertAfterId(rundown, parent, options.after, options.before);
      const before = options?.before === true ? after : (options.before ?? null);
      return { after, before };
    })();

    // the clone belongs to the group it lands in, not to the group of its original
    (clonedEntry as OntimeEvent | OntimeDelay | OntimeMilestone).parent = parent?.id ?? null;
    return addToRundown(rundown, clonedEntry, parent, position.after, position.before);
  }
}

/**
 * Groups a list of entries
 * It ensures that the entries get reassigned parent and the group gets a list of events
 * The group will be created at the index of the first event in the order, not at the lowest index
 * Mutates the given rundown
 */
function group(rundown: Rundown, entryIds: EntryId[]): OntimeGroup {
  const newGroup = createGroup({ id: getUniqueId(rundown) });

  const nestedEvents: EntryId[] = [];
  let firstIndex = -1;
  for (let i = 0; i < entryIds.length; i++) {
    const entryId = entryIds[i];
    const entry = rundown.entries[entryId];
    if (!entry || isOntimeGroup(entry)) {
      // invalid operation, we skip this entry
      continue;
    }

    // the group will be created at the first selected event position
    // note that this is not the lowest index
    if (firstIndex === -1) {
      firstIndex = rundown.order.indexOf(entryId);
    }

    nestedEvents.push(entryId);
    entry.parent = newGroup.id;
    rundown.flatOrder = rundown.flatOrder.filter((id) => id !== entryId);
    rundown.order = rundown.order.filter((id) => id !== entryId);
  }

  newGroup.entries = nestedEvents;
  const insertIndex = Math.max(0, firstIndex);
  // we have filtered the items from the order
  // we will insert them now, with only the group at top level ...
  rundown.order = insertAtIndex(insertIndex, newGroup.id, rundown.order);
  rundown.entries[newGroup.id] = newGroup;

  return newGroup;
}

/**
 * Deletes a group and moves all its children to the top level order
 */
function ungroup(rundown: Rundown, group: OntimeGroup) {
  // get the events from the group and merge them into the order where the group was
  const nestedEvents = group.entries;
  const groupIndex = rundown.order.indexOf(group.id);
  rundown.order.splice(groupIndex, 1, ...nestedEvents);

  // delete the group from entries and remove its reference from the child events
  delete rundown.entries[group.id];
  for (let i = 0; i < nestedEvents.length; i++) {
    const eventId = nestedEvents[i];
    const entry = rundown.entries[eventId];
    if (!entry) {
      throw new Error('Entry not found');
    }
    (entry as OntimeEvent | OntimeDelay).parent = null;
  }
}

/**
 * Renumbers a range of events
 */
function renumber(
  rundown: Rundown,
  ids: EntryId[],
  prefix: string,
  start: IncrementNumber,
  increment: IncrementNumber,
) {
  const maxPrecision = Math.max(increment.precision, start.precision);

  //scale both factions so they have matching precision
  increment.faction = increment.faction * Math.pow(10, maxPrecision - increment.precision);
  start.faction = start.faction * Math.pow(10, maxPrecision - start.precision);

  for (let i = 0; i < ids.length; i++) {
    const currentId = ids[i];
    const currentEntry = rundown.entries[currentId];
    if (!currentEntry || !isOntimeEvent(currentEntry))
      throw new InvalidEntryOperationError('A given id was not an event');

    //note: we know this dose not handle role over from the fraction into the integer
    const integer = String(start.integer + increment.integer * i);
    const fraction = maxPrecision
      ? '.' + String(start.faction + increment.faction * i).padStart(maxPrecision, '0')
      : '';

    rundownMutation.edit(rundown, {
      id: currentId,
      cue: `${prefix}${integer}${fraction}`,
    });
  }
}

export const rundownMutation = {
  add: addToRundown,
  edit,
  remove,
  removeAll,
  reorder,
  applyDelay,
  swap,
  clone,
  group,
  ungroup,
  renumber,
};

/**
 * Returns a rundown in the processed shape used by clients.
 * The loaded rundown is served directly from cache, other rundowns are read from disk and processed.
 */
export function getProcessedRundown(rundownId: string): Readonly<Rundown> {
  if (rundownId === cachedRundown.id) {
    return cachedRundown;
  }

  const stored = getStoredRundown(rundownId);
  const processed = processRundown(stored, getDataProvider().getCustomFields());
  return {
    id: stored.id,
    title: stored.title,
    entries: processed.entries,
    order: processed.order,
    flatOrder: processed.flatEntryOrder,
    revision: stored.revision,
  };
}

/**
 * The loaded rundown as it would be processed with the patches saved, without saving them
 * The patches go to the copy a transaction makes, which is never committed
 */
export function previewEdits(patches: PatchWithId[]): { rundown: Rundown; metadata: RundownMetadata } {
  const { rundown, customFields } = createTransaction({ mutableRundown: true });
  for (const patch of patches) {
    edit(rundown, patch);
  }
  return { rundown, metadata: processRundown(rundown, customFields, { mutate: true }) };
}

/**
 * Adds a new custom field at the end of the list
 */
function customFieldAdd(customFields: CustomFields, newCustomField: CustomField) {
  customFields.push(newCustomField);
}

/**
 * Edits an existing custom field in place, keeping its position
 * Properties left undefined keep their value, a field without a label would be dropped on the next load
 */
function customFieldEdit(
  customFields: CustomFields,
  key: CustomFieldKey,
  patch: CustomFieldPatch,
): { oldKey: CustomFieldKey; newKey: CustomFieldKey } {
  const index = customFields.findIndex((field) => field.key === key);
  const field = customFields[index];
  const label = patch.label || field.label;
  const newKey = customFieldLabelToKey(label);
  const edited = { ...field, key: newKey, label, colour: patch.colour ?? field.colour };
  // only option fields hold options, the service refuses them for other types
  if (edited.type === 'option' && patch.options) {
    edited.options = patch.options;
  }
  customFields[index] = edited;
  return { oldKey: key, newKey };
}

/**
 * Removes a custom field from the list
 */
function customFieldRemove(customFields: CustomFields, key: CustomFieldKey) {
  const index = customFields.findIndex((field) => field.key === key);
  if (index !== -1) {
    customFields.splice(index, 1);
  }
}

/**
 * Sorts the list by the given keys, fields left out keep their relative order at the end
 * The list is changed in place, as the transaction commits this array
 */
function customFieldReorder(customFields: CustomFields, order: CustomFieldKey[]) {
  customFields.splice(0, customFields.length, ...sortCustomFields(customFields, order));
}

/**
 * Merges fields into the list, in place like reorder
 */
function customFieldMerge(customFields: CustomFields, incoming: Readonly<CustomFields>) {
  customFields.splice(0, customFields.length, ...mergeCustomFieldList(customFields, incoming));
}

/**
 * Iterates through all entries of a rundown and renames a custom field
 */
function customFieldRenameUsages(rundown: Rundown, oldKey: CustomFieldKey, newKey: CustomFieldKey) {
  Object.keys(rundown.entries).forEach((entryId) => {
    const entry = rundown.entries[entryId];
    // an empty value is moved too, otherwise it stays under a key which no longer exists
    if ('custom' in entry && Object.hasOwn(entry.custom, oldKey)) {
      // copy the data a new key and delete the old key
      entry.custom[newKey] = entry.custom[oldKey];
      delete entry.custom[oldKey];
    }
  });
}

/**
 * Iterates through all entries of a rundown and changes the values of an option field
 * @param changes old values with their new value, empty removes the value
 */
function customFieldChangeOptionUsages(rundown: Rundown, key: CustomFieldKey, changes: ReadonlyMap<string, string>) {
  Object.keys(rundown.entries).forEach((entryId) => {
    const entry = rundown.entries[entryId];
    if (!('custom' in entry) || !Object.hasOwn(entry.custom, key)) return;
    const newValue = changes.get(entry.custom[key]);
    if (newValue === undefined) return;
    if (newValue === '') {
      delete entry.custom[key];
    } else {
      entry.custom[key] = newValue;
    }
  });
}

/**
 * Iterates through all entries of a rundown and removes data associated with a custom field
 */
function customFieldRemoveUsages(rundown: Rundown, key: CustomFieldKey) {
  Object.keys(rundown.entries).forEach((entryId) => {
    const entry = rundown.entries[entryId];
    if ('custom' in entry && Object.hasOwn(entry.custom, key)) {
      delete entry.custom[key];
    }
  });
}

export const customFieldMutation = {
  add: customFieldAdd,
  edit: customFieldEdit,
  remove: customFieldRemove,
  reorder: customFieldReorder,
  merge: customFieldMerge,
  renameUsages: customFieldRenameUsages,
  changeOptionUsages: customFieldChangeOptionUsages,
  removeUsages: customFieldRemoveUsages,
};

/**
 * Stores a parsed rundown in place of the stored one of the same id, loaded or background
 * The rundown is processed against the project custom fields, as with any commit
 * Replacing the loaded rundown does not switch rundowns, the runtime reconciles on the change
 */
export async function replaceStoredRundown(parsedRundown: Readonly<Rundown>) {
  if (parsedRundown.id === cachedRundown.id) {
    init(parsedRundown, projectCustomFields);
    return;
  }

  const processed = processRundown(parsedRundown, projectCustomFields);
  await getDataProvider().setRundown(parsedRundown.id, {
    id: parsedRundown.id,
    title: parsedRundown.title,
    entries: processed.entries,
    order: processed.order,
    flatOrder: processed.flatEntryOrder,
    revision: parsedRundown.revision,
  });
}

/**
 * Expose function to add an initial rundown to the system
 */
export function init(initialRundown: Readonly<Rundown>, initialCustomFields: Readonly<CustomFields>) {
  const rundown = cloneRundown(initialRundown);
  const customFields = structuredClone(initialCustomFields) as CustomFields;
  const processedData = processRundown(rundown, customFields, { mutate: true });

  projectCustomFields = customFields;

  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- we are not interested in the iteration data
  const { previousEvent, latestEvent, entries, order, ...metadata } = processedData;

  // a fresh object, so that the record already stored for a previously loaded rundown keeps
  // pointing at that rundown's data - see the note on cachedRundown
  cachedRundown = {
    id: rundown.id,
    title: rundown.title,
    entries,
    order,
    flatOrder: metadata.flatEntryOrder,
    revision: rundown.revision,
  };
  rundownMetadata = metadata;

  // defer writing to the database
  getDataProvider().setRundown(cachedRundown.id, cachedRundown);

  return { rundown, rundownMetadata, customFields, revision: rundown.revision };
}

export const rundownCache = {
  init,
  get: () => {
    return {
      rundown: cachedRundown,
      metadata: rundownMetadata,
      customFields: projectCustomFields,
    };
  },
};

/**
 * Computes derived rundown metadata (delays, gaps, group times, ordered lists).
 * By default the input rundown is not mutated — entries are cloned as they are processed.
 * Callers that own a writable rundown can pass `{ mutate: true }` to skip the per-entry clone.
 * @private should not be called outside of `rundown.dao.ts`, exported for testing
 */
export function processRundown(
  initialRundown: Readonly<Rundown>,
  customFields: Readonly<CustomFields>,
  options?: { mutate?: boolean },
): ProcessedRundownMetadata {
  const { process, getMetadata } = makeRundownMetadata(customFields, options);

  for (let i = 0; i < initialRundown.order.length; i++) {
    const currentEntry = initialRundown.entries[initialRundown.order[i]];
    if (!currentEntry) continue;

    const processedEntry = process(currentEntry, null);
    if (!isOntimeGroup(processedEntry)) continue;

    // process nested entries and recompute aggregate group fields
    let groupStartTime: number | null = null;
    let groupEndTime: number | null = null;
    let isFirstLinked = false;
    const groupEvents: EntryId[] = [];
    processedEntry.duration = 0;

    for (let j = 0; j < processedEntry.entries.length; j++) {
      const nestedEntry = initialRundown.entries[processedEntry.entries[j]];
      if (!nestedEntry) continue;

      groupEvents.push(nestedEntry.id);
      const processedNestedEntry = process(nestedEntry, processedEntry.id);

      // skip metadata aggregation for non-playable nested entries
      if (!isOntimeEvent(processedNestedEntry) || !isPlayableEvent(processedNestedEntry)) continue;

      if (groupStartTime === null) {
        groupStartTime = processedNestedEntry.timeStart;
        isFirstLinked = Boolean(processedNestedEntry.linkStart);
      } else {
        // the first playable event's gap is to an event before the group, so it is not part of the group
        processedEntry.duration += processedNestedEntry.gap;
      }
      groupEndTime = processedNestedEntry.timeEnd;
      processedEntry.duration += processedNestedEntry.duration;
    }

    processedEntry.timeStart = groupStartTime;
    processedEntry.timeEnd = groupEndTime;
    processedEntry.isFirstLinked = isFirstLinked;
    processedEntry.entries = groupEvents;
  }

  return getMetadata();
}
