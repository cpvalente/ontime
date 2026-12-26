import {
  CustomField,
  CustomFieldKey,
  EntryCustomFields,
  EntryId,
  ImportedFields,
  Maybe,
  OntimeBaseEvent,
  OntimeDelay,
  OntimeEntry,
  OntimeEvent,
  OntimeGroup,
  OntimeMilestone,
  ProjectRundown,
  ProjectRundowns,
  Rundown,
  RundownDefaults,
  RundownEntries,
  SupportedEntry,
  TimeStrategy,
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
  dayInMs,
  generateId,
  getCueCandidate,
  makeString,
  maxDuration,
  validateEndAction,
  parsePhaseOverride,
  validateTimerType,
  validateTimes,
} from 'ontime-utils';

import { InvalidEntryOperationError } from './rundown.errors.js';
import { RundownMetadata } from './rundown.types.js';

export function getEventBeforeInsert(
  rundown: Rundown,
  afterId: EntryId | null,
  parent: OntimeGroup | null,
): OntimeEvent | null {
  let index: number;
  if (afterId !== null) {
    // after a group means after its last child
    const anchor = rundown.entries[afterId];
    const lastId = isOntimeGroup(anchor) && anchor.entries.length > 0 ? anchor.entries.at(-1)! : afterId;
    index = rundown.flatOrder.indexOf(lastId);
  } else if (parent) {
    index = rundown.flatOrder.indexOf(parent.id) - 1;
  } else {
    return null;
  }

  for (let i = index; i >= 0; i--) {
    const entry = rundown.entries[rundown.flatOrder[i]];
    if (isOntimeEvent(entry)) return entry;
  }
  return null;
}

/**
 * An event without a start or end begins where the previous event ends, and links to it if the defaults say so
 * An event given a start keeps it, unless the payload asks to link
 */
export function applyRundownDefaults<T extends Partial<OntimeEntry>>(
  eventData: T,
  defaults: RundownDefaults,
  parent: OntimeGroup | null,
  previousEvent: OntimeEvent | null,
): T {
  const entry = { ...eventData };

  if (isOntimeEvent(entry)) {
    if (entry.timeStart === undefined && entry.timeEnd === undefined && previousEvent) {
      entry.timeStart = previousEvent.timeEnd;
      entry.linkStart ??= defaults.linkPrevious;
    }
    entry.timerType ??= defaults.timerType;
    entry.endAction ??= defaults.endAction;
    entry.timeStrategy ??= defaults.timeStrategy;
    if (entry.duration === undefined && entry.timeEnd === undefined) {
      entry.duration = defaults.duration;
    }
  }

  if (defaults.inheritGroupColour && parent && (isOntimeEvent(entry) || isOntimeMilestone(entry)) && !entry.colour) {
    entry.colour = parent.colour;
  }

  return entry;
}

/**
 * Generates a fully formed RundownEntry of the patch type
 */
export function generateEvent(
  rundown: Rundown,
  eventData: Partial<OntimeEvent> | Partial<OntimeDelay> | Partial<OntimeGroup> | Partial<OntimeMilestone>,
  afterId: EntryId | null,
  parent?: EntryId,
): OntimeEntry {
  if (isOntimeEvent(eventData)) {
    const event = createEvent(eventData, getCueCandidate(rundown.entries, rundown.flatOrder, afterId, parent));
    if (!event) throw new InvalidEntryOperationError('Invalid event type');
    return event;
  }

  const id = eventData.id || getUniqueId(rundown);

  if (isOntimeDelay(eventData)) {
    return createDelay({ duration: eventData.duration ?? 0, id });
  }

  // TODO(v4): allow user to provide a larger patch of the group entry
  if (isOntimeGroup(eventData)) {
    return createGroup({ id, title: eventData.title ?? '' });
  }

  if (isOntimeMilestone(eventData)) {
    return createMilestone({ ...eventData, id });
  }

  throw new InvalidEntryOperationError('Invalid event type');
}

/**
 * Gets the last valid insertion reference for a top-level rundown or group order.
 * Used when appending entries and when generating cues from the preceding entry.
 */
export function getLastInsertId(rundown: Rundown, parent: OntimeGroup | null): EntryId | null {
  const insertionList = parent ? parent.entries : rundown.order;
  return insertionList[insertionList.length - 1] ?? null;
}

/**
 * Resolves a `before` insertion option to the first entry in the relevant order when `true` is provided.
 * String values are already explicit anchors and are returned unchanged.
 */
export function getFirstInsertId(rundown: Rundown, parent: OntimeGroup | null, before: EntryId | true): EntryId | null {
  if (before !== true) {
    return before;
  }

  const insertionList = parent ? parent.entries : rundown.order;
  return insertionList[0] ?? null;
}

/**
 * Gets the sibling before a `before` insertion anchor in the top-level or group order.
 * Returns `null` when the new entry will be inserted at the start.
 */
export function getPreviousInsertId(
  rundown: Rundown,
  parent: OntimeGroup | null,
  beforeId: EntryId | null,
): EntryId | null {
  if (beforeId === null) {
    return null;
  }

  const insertionList = parent ? parent.entries : rundown.order;
  const beforeIndex = insertionList.indexOf(beforeId);
  if (beforeIndex < 1) {
    return null;
  }

  return insertionList[beforeIndex - 1] ?? null;
}

export function createEventPatch(originalEvent: OntimeEvent, patchEvent: Partial<OntimeEvent>): OntimeEvent {
  if (Object.keys(patchEvent).length === 0) {
    return originalEvent;
  }

  const { timeStart, timeEnd, duration, timeStrategy } = validateTimes(
    patchEvent?.timeStart ?? originalEvent.timeStart,
    patchEvent?.timeEnd ?? originalEvent.timeEnd,
    patchEvent?.duration ?? originalEvent.duration,
    patchEvent?.timeStrategy ?? inferStrategy(patchEvent?.timeEnd, patchEvent?.duration, originalEvent.timeStrategy),
  );

  return {
    id: originalEvent.id,
    type: SupportedEntry.Event,
    flag: typeof patchEvent.flag === 'boolean' ? patchEvent.flag : originalEvent.flag,
    title: makeString(patchEvent.title, originalEvent.title),
    timeStart,
    timeEnd,
    duration,
    timeStrategy,
    linkStart: typeof patchEvent.linkStart === 'boolean' ? patchEvent.linkStart : originalEvent.linkStart,
    endAction: validateEndAction(patchEvent.endAction, originalEvent.endAction),
    timerType: validateTimerType(patchEvent.timerType, originalEvent.timerType),
    countToEnd: typeof patchEvent.countToEnd === 'boolean' ? patchEvent.countToEnd : originalEvent.countToEnd,
    skip: typeof patchEvent.skip === 'boolean' ? patchEvent.skip : originalEvent.skip,
    note: makeString(patchEvent.note, originalEvent.note),
    colour: makeString(patchEvent.colour, originalEvent.colour),
    delay: originalEvent.delay, // is regenerated if timer related data is changed
    dayOffset: originalEvent.dayOffset, // is regenerated if timer related data is changed
    gap: originalEvent.gap, // is regenerated if timer related data is changed
    // short circuit empty string
    cue: makeString(patchEvent.cue ?? null, originalEvent.cue),
    parent: originalEvent.parent,
    revision: originalEvent.revision,
    timeWarning: parsePhaseOverride(patchEvent.timeWarning, originalEvent.timeWarning),
    timeDanger: parsePhaseOverride(patchEvent.timeDanger, originalEvent.timeDanger),
    custom: { ...originalEvent.custom, ...patchEvent.custom },
    triggers: patchEvent.triggers ?? originalEvent.triggers,
  };
}

export function createGroupPatch(originalGroup: OntimeGroup, patchGroup: Partial<OntimeGroup>): OntimeGroup {
  if (Object.keys(patchGroup).length === 0) {
    return originalGroup;
  }

  const maybeTargetDuration = () => {
    if (typeof patchGroup.targetDuration === 'number') {
      return patchGroup.targetDuration;
    }
    if (patchGroup.targetDuration === null || patchGroup.targetDuration === '') {
      return null;
    }
    return originalGroup.targetDuration;
  };

  return {
    id: originalGroup.id,
    type: SupportedEntry.Group,
    title: makeString(patchGroup.title, originalGroup.title),
    note: makeString(patchGroup.note, originalGroup.note),
    entries: patchGroup.entries ?? originalGroup.entries,
    targetDuration: maybeTargetDuration(),
    colour: makeString(patchGroup.colour, originalGroup.colour),
    revision: originalGroup.revision,
    timeStart: originalGroup.timeStart,
    timeEnd: originalGroup.timeEnd,
    duration: originalGroup.duration,
    isFirstLinked: originalGroup.isFirstLinked,
    custom: { ...originalGroup.custom, ...patchGroup.custom },
  };
}

export function createMilestonePatch(
  originalMilestone: OntimeMilestone,
  patchMilestone: Partial<OntimeMilestone>,
): OntimeMilestone {
  if (Object.keys(patchMilestone).length === 0) {
    return originalMilestone;
  }

  return {
    id: originalMilestone.id,
    type: SupportedEntry.Milestone,
    cue: makeString(patchMilestone.cue ?? null, originalMilestone.cue),
    title: makeString(patchMilestone.title, originalMilestone.title),
    note: makeString(patchMilestone.note, originalMilestone.note),
    colour: makeString(patchMilestone.colour, originalMilestone.colour),
    revision: originalMilestone.revision,
    custom: { ...originalMilestone.custom, ...patchMilestone.custom },
    parent: originalMilestone.parent,
  };
}

/**
 * Utility function for patching an existing event with new data
 * Increments the revision of the event when applying the patch
 */
export function applyPatchToEntry(eventFromRundown: OntimeEntry, patch: Partial<OntimeEntry>): OntimeEntry {
  if (isOntimeEvent(eventFromRundown)) {
    const newEvent = createEventPatch(eventFromRundown as OntimeEvent, patch as Partial<OntimeEvent>);
    newEvent.revision++;
    return newEvent;
  }

  if (isOntimeGroup(eventFromRundown)) {
    const newGroup = createGroupPatch(eventFromRundown as OntimeGroup, patch as Partial<OntimeGroup>);
    newGroup.revision++;
    return newGroup;
  }

  if (isOntimeMilestone(eventFromRundown)) {
    const newMilestone = createMilestonePatch(eventFromRundown as OntimeMilestone, patch as Partial<OntimeMilestone>);
    newMilestone.revision++;
    return newMilestone;
  }

  // only delay is left
  return { ...eventFromRundown, ...patch } as OntimeDelay;
}

/**
 * Function infers strategy for a patch with only partial timer data
 * @param end
 * @param duration
 * @param fallback
 * @returns
 */
function inferStrategy(end: unknown, duration: unknown, fallback: TimeStrategy): TimeStrategy {
  if (end && !duration) {
    return TimeStrategy.LockEnd;
  }

  if (!end && duration) {
    return TimeStrategy.LockDuration;
  }
  return fallback;
}

/**
 * Whether a given ID is exists in the current rundown
 */
export function hasId(rundown: Rundown, id: EntryId): boolean {
  return Object.hasOwn(rundown.entries, id);
}

/**
 * Returns an ID guaranteed to be unique
 */
export function getUniqueId(rundown: Rundown): EntryId {
  let id: EntryId;
  do {
    id = generateId();
  } while (rundown.entries[id]);
  return id;
}

/**
 * Builds an entry patch containing exactly the fields the spreadsheet supplied, for both built-in
 * and custom fields. Everything the sheet did not map is left out, so applying the patch keeps the
 * existing value for those fields.
 */
function buildImportPatch(entry: OntimeEntry, providedFields: ImportedFields): Partial<OntimeEntry> {
  const source = entry as Record<string, unknown>;
  const patch: Record<string, unknown> = {};
  for (const field of providedFields.event) {
    patch[field] = source[field];
  }
  if (providedFields.custom.length > 0) {
    const entryCustom = (source.custom ?? {}) as EntryCustomFields;
    const custom: EntryCustomFields = {};
    for (const key of providedFields.custom) {
      custom[key] = entryCustom[key] ?? '';
    }
    patch.custom = custom;
  }
  return patch as Partial<OntimeEntry>;
}

/**
 * Merges an imported rundown into an existing one
 * - the incoming rundown is the source of truth for entry identity and structure (order + grouping)
 * - a matched entry of the same type is merged field-by-field: a field the sheet provided overwrites
 *   (even when empty), a field the sheet cannot express (an event's automations, a group's target
 *   duration, an unmapped custom field) is kept from the existing entry
 * - a new id, or an id whose type changed, takes the incoming entry wholesale
 * - existing entries absent from the incoming rundown are dropped
 */
export function mergeRundownPreservingFields(
  incoming: Readonly<Rundown>,
  existing: Readonly<Rundown>,
  providedFields: ImportedFields,
): Rundown {
  const entries: RundownEntries = {};

  for (const [id, incomingEntry] of Object.entries(incoming.entries)) {
    const existingEntry = existing.entries[id];

    // a new id, or one whose type changed, is not compatible for a merge: take the incoming data
    if (existingEntry === undefined || existingEntry.type !== incomingEntry.type) {
      entries[id] = incomingEntry;
      continue;
    }

    // merge the sheet's data onto the existing entry through the canonical patch function, which
    // keeps every unmapped field and infers an event's time strategy from the provided times
    // patch a copy: with nothing to patch, applyPatchToEntry returns its input and would bump the
    // revision of the live entry before the merged rundown is committed
    const merged = applyPatchToEntry(cloneEntryData(existingEntry), buildImportPatch(incomingEntry, providedFields));
    // grouping comes from the sheet structure, not a data column: a group owns its children, every
    // other entry knows its parent
    const structure = isOntimeGroup(incomingEntry)
      ? { entries: incomingEntry.entries }
      : { parent: incomingEntry.parent };
    entries[id] = cloneEntryData({ ...merged, ...structure });
  }

  return {
    id: existing.id,
    title: existing.title,
    order: [...incoming.order],
    flatOrder: [...incoming.flatOrder],
    revision: existing.revision + 1,
    entries,
  };
}

/**
 * Whether the currently playing event survives a change to its rundown,
 * i.e. it still exists and is playable in the new version.
 */
export function isLoadedPlayable(loadedEventId: EntryId, rundown: Readonly<Rundown>): boolean {
  const entry = rundown.entries[loadedEventId];
  return entry !== undefined && isOntimeEvent(entry) && isPlayableEvent(entry);
}

/**
 * Given an event and a patch to that event checks whether there are actual changes to the dataset
 * @param existingEvent
 * @param newEvent
 * @returns
 */
export function hasChanges<T extends OntimeBaseEvent>(existingEvent: T, newEvent: Partial<T>): boolean {
  return Object.keys(newEvent).some(
    (key) => !Object.hasOwn(existingEvent, key) || existingEvent[key as keyof T] !== newEvent[key as keyof T],
  );
}

/**
 * Deletes the first instance of string from an array of strings
 * Used for cases when we want to delete an ID from an array
 *
 * We keep this just for backend because the use of `toSpliced` does not have enough browser support
 */
export function deleteById(array: EntryId[], deleteId: EntryId): EntryId[] {
  const deleteIndex = array.findIndex((id) => id === deleteId);
  if (deleteIndex === -1) {
    return array;
  }
  return array.toSpliced(deleteIndex, 1);
}

/**
 * Gathers business logic for how to clone an OntimeEvent
 */
export function cloneEvent(entry: OntimeEvent, newId: EntryId): OntimeEvent {
  const newEntry = structuredClone(entry);
  newEntry.id = newId;
  newEntry.revision = 0;
  return newEntry;
}

/**
 * Gathers business logic for how to clone an OntimeDelay
 */
export function cloneDelay(entry: OntimeDelay, newId: EntryId): OntimeDelay {
  const newEntry = structuredClone(entry);
  newEntry.id = newId;
  return newEntry;
}

/**
 * Gathers business logic for how to clone an OntimeMilestone
 */
export function cloneMilestone(entry: OntimeMilestone, newId: EntryId): OntimeMilestone {
  const newEntry = structuredClone(entry);
  newEntry.id = newId;
  return newEntry;
}

/**
 * Gathers business logic for how to clone an OntimeGroup
 */
export function cloneGroup(entry: OntimeGroup, newId: EntryId): OntimeGroup {
  const newEntry = structuredClone(entry);
  newEntry.id = newId;

  // in groups, we need to remove the events references
  newEntry.entries = [];
  newEntry.title = `${entry.title || 'Untitled'} (copy)`;
  newEntry.revision = 0;
  return newEntry;
}

/**
 * Clones a group and all its nested entries
 */
export function makeDeepClone(
  group: OntimeGroup,
  rundown: Rundown,
  // the nested entries are read from the rundown the group comes from, new ids are unique in the target rundown
  source: Readonly<Rundown> = rundown,
): { newGroup: OntimeGroup; nestedEntries: OntimeEntry[] } {
  const newGroupId = getUniqueId(rundown);
  const newGroup = cloneGroup(group, newGroupId);
  // the copy marker tells a group from its original, a group pasted into another rundown has no original beside it
  if (source !== rundown) {
    newGroup.title = group.title;
  }
  const nestedEntries: OntimeEntry[] = [];
  const nestedEntryIds: EntryId[] = [];

  for (let i = 0; i < group.entries.length; i++) {
    const nestedEntryId = group.entries[i];
    const nestedEntry = source.entries[nestedEntryId];
    if (!nestedEntry) {
      continue;
    }

    // clone the event and assign it to the new group
    const nestedEntryNewId = getUniqueId(rundown);
    const newNestedEntry = cloneSimpleRundownEntry(nestedEntry, nestedEntryNewId);
    (newNestedEntry as OntimeEvent | OntimeDelay | OntimeMilestone).parent = newGroup.id;

    nestedEntryIds.push(nestedEntryNewId);
    nestedEntries.push(newNestedEntry);
  }

  // update the new group with the nested entries
  newGroup.entries = nestedEntryIds;

  return { newGroup, nestedEntries };
}

/**
 * Receives an entry and chooses the correct cloning strategy
 * @throws if the source entry is unknown or a group
 */
export function cloneSimpleRundownEntry(entry: OntimeEntry, newId: EntryId): OntimeEntry {
  if (isOntimeEvent(entry)) {
    return cloneEvent(entry, newId);
  } else if (isOntimeDelay(entry)) {
    return cloneDelay(entry, newId);
  } else if (isOntimeMilestone(entry)) {
    return cloneMilestone(entry, newId);
  }
  throw new Error(`Unsupported entry type for cloning: ${entry}`);
}

export function getDuplicatedRundownTitle(title: string): string {
  // Drop a trailing high surrogate if the length limit splits a Unicode symbol.
  return `Copy of ${title}`.slice(0, 64).replace(/[\uD800-\uDBFF]$/u, '');
}

/**
 * Fast, shape-aware clone of a single entry, preserving its identity (id, revision, etc).
 * Drop-in replacement for `structuredClone(entry)`
 */
export function cloneEntryData<T extends OntimeEntry>(entry: T): T {
  switch (entry.type) {
    case SupportedEntry.Event: {
      const clone: OntimeEvent = { ...entry };
      if (clone.custom) clone.custom = { ...clone.custom };
      if (clone.triggers) clone.triggers = clone.triggers.map((trigger) => ({ ...trigger }));
      return clone as T;
    }
    case SupportedEntry.Group: {
      const clone: OntimeGroup = { ...entry };
      if (clone.custom) clone.custom = { ...clone.custom };
      if (clone.entries) clone.entries = clone.entries.slice();
      return clone as T;
    }
    case SupportedEntry.Milestone: {
      const clone: OntimeMilestone = { ...entry };
      if (clone.custom) clone.custom = { ...clone.custom };
      return clone as T;
    }
    case SupportedEntry.Delay:
      return { ...entry } as T;
    default: {
      // exhaustiveness guard: a new member of `SupportedEntry` is named in the error here
      const unhandled: never = entry;
      throw new Error(`Unsupported entry type for cloning: ${(unhandled as OntimeEntry).type}`);
    }
  }
}

/**
 * Fast, shape-aware clone of a whole rundown.
 * Drop-in replacement for `structuredClone(rundown)`: every entry (and its nested
 * `custom` / `triggers` / `entries` containers) gets its own copy, so callers can mutate
 * the result freely without touching the source - same contract as structuredClone,
 * at a fraction of the cost since we skip the generic serialization algorithm.
 */
export function cloneRundown(rundown: Readonly<Rundown>): Rundown {
  const entries: RundownEntries = {};
  for (const id in rundown.entries) {
    entries[id] = cloneEntryData(rundown.entries[id]);
  }
  return {
    id: rundown.id,
    title: rundown.title,
    revision: rundown.revision,
    order: rundown.order.slice(),
    flatOrder: rundown.flatOrder.slice(),
    entries,
  };
}

/**
 * Entry fields which processing derives from the rundown, the project file does not store them
 * The rundown's flatOrder is derived as well
 */
const derivedEntryFields: Record<SupportedEntry, readonly string[]> = {
  [SupportedEntry.Event]: ['parent', 'delay', 'dayOffset', 'gap'],
  [SupportedEntry.Delay]: ['parent'],
  [SupportedEntry.Milestone]: ['parent'],
  [SupportedEntry.Group]: ['timeStart', 'timeEnd', 'duration', 'isFirstLinked'],
};

/**
 * A rundown as the project file stores it: only the user input, processing derives the rest when it loads
 */
export function toStoredRundown(rundown: Readonly<Rundown>) {
  const entries = Object.fromEntries(
    Object.entries(rundown.entries).map(([id, entry]) => {
      const stored: Partial<OntimeEntry> = { ...entry };
      for (const field of derivedEntryFields[entry.type]) {
        delete stored[field as keyof OntimeEntry];
      }
      return [id, stored];
    }),
  );
  return { id: rundown.id, title: rundown.title, order: rundown.order, entries, revision: rundown.revision };
}

/**
 * Utility for calculating if the current events should have a day offset
 * Events without a duration never move the rundown to the next day, nor keep it from moving
 * @param current the current event under test
 * @param previous the last event before it which has a duration
 * @returns 0 or 1 for easy accumulation with the total days
 */
export function calculateDayOffset(
  current: Pick<OntimeEvent, 'timeStart' | 'duration'>,
  previous: Pick<OntimeEvent, 'timeStart' | 'duration'> | null,
) {
  // if there is no previous there can't be a day offset
  if (!previous) {
    return 0;
  }

  // an event with no duration stays on the day of the events around it
  if (current.duration === 0) {
    return 0;
  }

  // a previous event with no duration does not push the current event to the next day
  if (previous.duration === 0) {
    return 0;
  }

  // an event is on the day it starts, the next day begins when a start is not after the one before it
  if (current.timeStart <= previous.timeStart) {
    return 1;
  }

  return 0;
}

/**
 * Whether an event without a duration starts after the midnight which the events before it run past
 * It is then on the next day, the events after it still count their days from the last event with a duration
 * One which starts after they end is left on their day, it may be a placeholder which was given no time
 * @param days the rundown day of the previous event
 * @param previous the last event before it which has a duration
 * @param latest the event before it which ends last
 */
export function isCueAfterMidnight(
  current: Pick<OntimeEvent, 'timeStart' | 'duration'>,
  days: number,
  previous: Pick<OntimeEvent, 'timeStart'> | null,
  latest: Pick<OntimeEvent, 'timeStart' | 'duration' | 'dayOffset'> | null,
): boolean {
  if (current.duration !== 0 || previous === null || latest === null) return false;
  if (current.timeStart > previous.timeStart) return false;
  const latestEnd = latest.dayOffset * dayInMs + latest.timeStart + latest.duration;
  return (days + 1) * dayInMs + current.timeStart <= latestEnd;
}

/**
 * Sanitises custom fields in an entry by removing fields
 * - if it does not exist in the project
 * - if the value is empty string
 * Mutates the entryCustomFields object
 */
export function cleanupCustomFields(
  entryCustomFields: EntryCustomFields,
  knownFields: ReadonlyMap<CustomFieldKey, CustomField>,
) {
  for (const field in entryCustomFields) {
    if (!knownFields.has(field)) {
      delete entryCustomFields[field];
    } else if (entryCustomFields[field] === '') {
      delete entryCustomFields[field];
    }
  }
}

/**
 * converts an index from the timedEventOrder to an index in the playableEventOrder
 * or returns null if it can not be found
 */
export function getPlayableIndexFromTimedIndex(metadata: RundownMetadata, index: number): number | null {
  const timedId = metadata.timedEventOrder[index];
  const playableIndex = metadata.playableEventOrder.findIndex((id) => id === timedId);
  return playableIndex < 0 ? null : playableIndex;
}

/**
 * converts a project rundowns map into an array of rundowns
 */
export function normalisedToRundownArray(rundowns: ProjectRundowns): ProjectRundown[] {
  return Object.values(rundowns).map(({ id, flatOrder, title, revision }) => {
    return { id, numEntries: flatOrder.length, title, revision };
  });
}

export type IncrementNumber = {
  integer: number;
  faction: number;
  precision: number;
};

/**
 * Parses a decimal string into integer part, fractional digits as an integer, and fractional digit count.
 * Splits on the first `.` only
 *
 * @param value - Numeric string, e.g. `"123"` or `"123.456"`.
 * @returns `integer` whole part, `faction` digits after the point as a number (0 when no fraction), `precision` digit count after `.`.
 * @throws {InvalidEntryOperationError} When the integer or fractional segment is not parseable as number
 */
export function getIntegerAndFraction(value: string): IncrementNumber {
  const [integerStr, factionStr] = value.split('.', 2);
  const integer = parseInt(integerStr);
  const precision = (factionStr ?? '').length;
  const faction = precision === 0 ? 0 : parseInt(factionStr);
  if (isNaN(integer) || isNaN(faction)) throw new InvalidEntryOperationError('input can not be converted to a number');
  return {
    integer,
    faction,
    precision,
  };
}

/**
 * Adjusts an event's duration to fit inside the group target
 * @param targetDuration - The desired total duration for the group, or null
 * @param groupDuration - The current total duration of all events in the group
 * @param eventDuration - The current duration of the event being adjusted
 * @returns The adjusted event duration, or null if targetDuration is null or
 *          the result would be negative
 */
export function eventDurationMatchGroupTarget({
  targetDuration,
  groupDuration,
  eventDuration,
}: {
  targetDuration: Maybe<number>;
  groupDuration: number;
  eventDuration: number;
}): Maybe<number> {
  if (targetDuration === null) return null;
  if (targetDuration === groupDuration) return null;
  const durationDiff = targetDuration - groupDuration;
  const newDuration = eventDuration + durationDiff;
  return newDuration < 0 || newDuration > maxDuration ? null : newDuration;
}
