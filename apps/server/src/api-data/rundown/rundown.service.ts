import {
  CustomField,
  CustomFieldKey,
  CustomFieldOption,
  CustomFieldPatch,
  CustomFields,
  EntryId,
  EventPostPayload,
  ImportedFields,
  InsertOptions,
  LogOrigin,
  NewCustomField,
  OntimeEntry,
  OntimeGroup,
  PasteEntries,
  PasteResult,
  PatchWithId,
  ProjectRundowns,
  RefetchKey,
  Rundown,
  RundownImportMergeStrategy,
  isOntimeDelay,
  isOntimeEvent,
  isOntimeGroup,
} from 'ontime-types';
import {
  customFieldLabelToKey,
  findCustomField,
  findCustomFieldOption,
  maxCustomFieldOptionLength,
  generateId,
  getErrorMessage,
  getInsertAfterId,
  renameScriptSource,
  resolveInsertParent,
  validateCustomFieldLabel,
  sanitiseCustomFieldOptions,
  calculateEnd,
  getGroupFitDuration,
  validateCustomFieldOptions,
  validateRundownTitle,
} from 'ontime-utils';

import { getDataProvider } from '../../classes/data-provider/DataProvider.js';
import { makeNewRundown } from '../../models/dataModel.js';
import { setLastLoadedRundown } from '../../services/app-state-service/appState.service.js';
import { notifyChange } from '../../services/change-service/change.service.js';
import { runtimeService } from '../../services/runtime-service/runtime.service.js';
import { parseCustomFields } from '../custom-fields/customFields.parser.js';
import { mergeCustomFieldList } from '../custom-fields/customFields.utils.js';
import * as logger from '../logs/logs.service.js';
import {
  type CloneOptions,
  createTransaction,
  customFieldMutation,
  getCurrentRundownId,
  getStoredRundown,
  replaceStoredRundown,
  rundownCache,
  rundownMutation,
} from './rundown.dao.js';
import {
  CustomFieldExistsError,
  CustomFieldNotFoundError,
  EntryExistsError,
  EntryNotFoundError,
  InvalidCustomFieldLabelError,
  InvalidCustomFieldOptionsError,
  InvalidCustomFieldOrderError,
  InvalidEntryOperationError,
  InvalidRundownTitleError,
  RundownDeleteConflictError,
} from './rundown.errors.js';
import { parseRundown } from './rundown.parser.js';
import {
  applyRundownDefaults,
  getEventBeforeInsert,
  cloneRundown,
  getDuplicatedRundownTitle,
  generateEvent,
  getFirstInsertId,
  getIntegerAndFraction,
  getLastInsertId,
  getPreviousInsertId,
  hasChanges,
  mergeRundownPreservingFields,
} from './rundown.utils.js';
import { assertInsertAnchorExists, assertInsertAnchorInOrder, assertSingleInsertAnchor } from './rundown.validation.js';

/**
 * creates a new entry with given data
 */
export async function addEntry(rundownId: string, eventData: EventPostPayload): Promise<OntimeEntry> {
  const { rundown, customFields, commit } = createTransaction({ rundownId, mutableRundown: true });

  assertSingleInsertAnchor(eventData);
  if ('custom' in eventData) assertValidCustomValues(customFields, eventData.custom);

  // we allow the user to provide an ID, but make sure it is unique
  if (eventData?.id && Object.hasOwn(rundown.entries, eventData.id)) {
    throw new EntryExistsError(eventData.id);
  }

  // resolve the parent, either from the payload or inferred from sibling position
  const parentId = resolveInsertParent(rundown, eventData);
  let parent: OntimeGroup | null = null;
  if (parentId) {
    const maybeParent = rundown.entries[parentId];
    if (!maybeParent || !isOntimeGroup(maybeParent)) {
      throw new InvalidEntryOperationError(`Invalid parent event with ID ${parentId}`);
    }
    parent = maybeParent;
  }

  assertInsertAnchorInOrder(rundown, parent, eventData);

  // normalise the position of the event in the rundown order
  const insertPosition = (() => {
    if (eventData.before !== undefined) {
      const beforeId = getFirstInsertId(rundown, parent, eventData.before);
      return { afterId: null, beforeId, cueAfterId: getPreviousInsertId(rundown, parent, beforeId) };
    }

    // if after is an ID, we will try and find the entry
    if (eventData.after !== undefined && eventData.after !== true) {
      const afterId = getInsertAfterId(rundown, parent, eventData.after);
      return { afterId, beforeId: null, cueAfterId: afterId };
    }

    return { afterId: null, beforeId: null, cueAfterId: getLastInsertId(rundown, parent) };
  })();

  const { rundownDefaults } = getDataProvider().getSettings();
  const previousEvent = getEventBeforeInsert(rundown, insertPosition.cueAfterId, parent);
  const entryData = applyRundownDefaults(eventData, rundownDefaults, parent, previousEvent);
  const newEntry = generateEvent(rundown, entryData, insertPosition.cueAfterId, parent?.id);
  if (parent && isOntimeGroup(newEntry)) {
    throw new InvalidEntryOperationError('Cannot add a group to another group');
  }

  // make mutations to rundown
  rundownMutation.add(rundown, newEntry, parent, insertPosition.afterId, insertPosition.beforeId);

  const { rundown: responseRundown, revision } = await commit();
  notifyChange({ target: RefetchKey.Rundown, revision, rundownId: rundown.id });

  return responseRundown.entries[newEntry.id] ?? newEntry;
}

/**
 * Applies a patch to an entry in the rundown
 */
export async function editEntry(rundownId: string, patch: PatchWithId): Promise<OntimeEntry> {
  const { rundown, customFields, commit } = createTransaction({ rundownId, mutableRundown: true });
  const currentEntry = rundown.entries[patch.id];

  /**
   * We validate the patch before applying it
   * - disallow edit an entry that does not exist
   * - disallow setting the cue to empty string
   * - disallow change the type of an entry
   */

  // could the entry have been deleted?
  if (!currentEntry) {
    throw new EntryNotFoundError('Entry not found');
  }

  // we cannot allow patching to a different type
  if (patch?.type && currentEntry.type !== patch.type) {
    throw new InvalidEntryOperationError('Invalid event type');
  }

  if ('custom' in patch) assertValidCustomValues(customFields, patch.custom, currentEntry);

  // if nothing changed, nothing to do
  if (!hasChanges(currentEntry, patch)) {
    return currentEntry;
  }

  const entry = rundownMutation.edit(rundown, patch);
  const { rundown: responseRundown, revision } = await commit();
  notifyChange({ target: RefetchKey.Rundown, revision, rundownId: rundown.id });

  return responseRundown.entries[entry.id] ?? entry;
}

/**
 * Applies a patch to several entries in the rundown
 */
export async function batchEditEntries(
  rundownId: string,
  ids: EntryId[],
  patch: Partial<OntimeEntry>,
): Promise<Rundown> {
  const { rundown, customFields, commit } = createTransaction({ rundownId, mutableRundown: true });

  /**
   * We can do some validation globally, but mostly we will validate each entry individually
   * - disallow setting the cue to empty string
   */
  if ('cue' in patch && patch.cue === '') {
    throw new InvalidEntryOperationError('Cue value invalid');
  }

  for (let i = 0; i < ids.length; i++) {
    const currentId = ids[i];
    const currentEntry = rundown.entries[currentId];
    /**
     * Most of the validation needs to be done in regard to the change
     * - cannot edit an entry that does not exist
     * - disallow change the type of an entry
     * - disallow change the ID of an entry
     */
    // could the entry have been deleted?
    if (!currentEntry) {
      continue;
    }

    // we cannot allow patching to a different type
    if (patch?.type && currentEntry.type !== patch.type) {
      throw new InvalidEntryOperationError('Invalid event type');
    }

    if ('custom' in patch) assertValidCustomValues(customFields, patch.custom, currentEntry);

    // if nothing changed, nothing to do
    if (!hasChanges(currentEntry, patch)) {
      continue;
    }

    rundownMutation.edit(rundown, { ...patch, id: currentId });
  }
  const { rundown: rundownResult, revision } = await commit();
  notifyChange({ target: RefetchKey.Rundown, revision, rundownId: rundown.id });

  return rundownResult;
}

/**
 * Removes the triggers of an automation from the events of every rundown in the project
 */
export async function removeAutomationTriggers(automationId: string): Promise<void> {
  const rundownIds = Object.keys(getDataProvider().getProjectRundowns());
  await Promise.all(
    rundownIds.map(async (rundownId) => {
      const { rundown, commit } = createTransaction({ rundownId, mutableRundown: true });
      let didChange = false;

      for (const entry of Object.values(rundown.entries)) {
        if (!isOntimeEvent(entry) || !entry.triggers) continue;
        const kept = entry.triggers.filter((trigger) => trigger.automationId !== automationId);
        if (kept.length === entry.triggers.length) continue;
        entry.triggers = kept;
        didChange = true;
      }

      if (!didChange) return;
      const { revision } = await commit();
      notifyChange({ target: RefetchKey.Rundown, revision, rundownId });
    }),
  );
}

/**
 * Option fields take one of their labels, or empty to clear the value; other fields take any value
 * Stored and imported data is never checked, it keeps its values
 * @throws if a value is not an option of its field
 */
function assertValidCustomValues(customFields: Readonly<CustomFields>, custom: unknown, currentEntry?: OntimeEntry) {
  if (typeof custom !== 'object' || custom === null) return;
  for (const [key, value] of Object.entries(custom)) {
    const field = findCustomField(customFields, key);
    if (field?.type !== 'option') continue;
    // values are labels, anything other than a string is refused
    if (typeof value === 'string' && (value === '' || findCustomFieldOption(field, value))) continue;
    // an entry can be resent with the value it holds, eg: one imported before the list had it
    if (currentEntry && 'custom' in currentEntry && currentEntry.custom[key] === value) continue;

    const labels = field.options.map((option) => option.label).join(', ');
    throw new InvalidCustomFieldOptionsError(
      `${JSON.stringify(value)} is not an option of ${field.label}, use one of: ${labels}, or empty to clear it`,
    );
  }
}

/**
 * Deletes a known entry from the current rundown
 */
export async function deleteEntries(rundownId: string, entryIds: EntryId[]): Promise<Rundown> {
  const { rundown, commit } = createTransaction({ rundownId, mutableRundown: true });

  for (let i = 0; i < entryIds.length; i++) {
    const entry = rundown.entries[entryIds[i]];
    if (!entry) {
      continue;
    }
    rundownMutation.remove(rundown, entry);
  }

  const { rundown: rundownResult, revision } = await commit();
  notifyChange({ target: RefetchKey.Rundown, revision, rundownId: rundown.id });

  return rundownResult;
}

/**
 * Deletes all entries from the current rundown
 */
export async function deleteAllEntries(rundownId: string): Promise<Rundown> {
  const { rundown, commit } = createTransaction({ rundownId, mutableRundown: true });

  rundownMutation.removeAll(rundown);

  const { rundown: rundownResult, revision } = await commit();
  notifyChange({ target: RefetchKey.Rundown, revision, rundownId: rundown.id });

  return rundownResult;
}

/**
 * Moves an event to a new position in the rundown
 * Handles moving across root orders (a group order and top level order)
 * @throws if entryId or destinationId not found
 */
export async function reorderEntry(
  rundownId: string,
  entryId: EntryId,
  destinationId: EntryId,
  order: 'before' | 'after' | 'insert',
) {
  const { rundown, commit } = createTransaction({ rundownId, mutableRundown: true });

  // check that both entries exist
  const eventFrom = rundown.entries[entryId];
  const eventTo = rundown.entries[destinationId];

  if (!eventFrom || !eventTo) {
    throw new EntryNotFoundError('Event not found');
  }

  rundownMutation.reorder(rundown, eventFrom, eventTo, order);

  const { rundown: rundownResult, revision } = await commit();
  notifyChange({ target: RefetchKey.Rundown, revision, rundownId: rundown.id });

  return rundownResult;
}

/**
 * @throws if an id is missing or not an Ontime event
 */
export async function renumberEntries(
  rundownId: string,
  ids: EntryId[],
  prefix: string,
  start: string,
  increment: string,
): Promise<Rundown> {
  const startNumber = getIntegerAndFraction(start);
  const incrementNumber = getIntegerAndFraction(increment);

  // if the prefix doesn't already include a separator or is empty, then insert a separator
  if (prefix !== '' && !prefix.endsWith('-') && !prefix.endsWith(' ')) prefix += ' ';

  const { rundown, commit } = createTransaction({ rundownId, mutableRundown: true, mutableCustomFields: false });

  rundownMutation.renumber(rundown, ids, prefix, startNumber, incrementNumber);

  const { rundown: rundownResult, revision } = await commit();
  notifyChange({ target: RefetchKey.Rundown, revision, rundownId: rundown.id });

  return rundownResult;
}

/**
 * Applies a delay into the rundown effectively changing the schedule
 * The applied delay is deleted
 */
export async function applyDelay(rundownId: string, delayId: EntryId): Promise<Rundown> {
  const { rundown, commit } = createTransaction({ rundownId, mutableRundown: true });

  // check that delay exists
  const delay = rundown.entries[delayId];
  if (!delay) {
    throw new EntryNotFoundError('Given delay ID not found');
  }
  if (!isOntimeDelay(delay)) {
    throw new InvalidEntryOperationError('Given delay ID not found');
  }

  // apply the delay and delete the it
  rundownMutation.applyDelay(rundown, delay);
  rundownMutation.remove(rundown, delay);

  const { rundown: rundownResult, revision } = await commit();
  notifyChange({ target: RefetchKey.Rundown, revision, rundownId: rundown.id });

  return rundownResult;
}

/**
 * Swaps the data between two events in the rundown
 */
export async function swapEvents(rundownId: string, fromId: EntryId, toId: EntryId): Promise<Rundown> {
  const { rundown, commit } = createTransaction({ rundownId, mutableRundown: true });
  const eventFrom = rundown.entries[fromId];
  const eventTo = rundown.entries[toId];

  // check that both entries exist
  if (!eventFrom || !eventTo) {
    throw new EntryNotFoundError('Event not found');
  }

  // we can only swap events
  if (!isOntimeEvent(eventFrom) || !isOntimeEvent(eventTo)) {
    throw new InvalidEntryOperationError('Both entries must be events');
  }

  rundownMutation.swap(rundown, eventFrom, eventTo);
  const { rundown: rundownResult, revision } = await commit();
  notifyChange({ target: RefetchKey.Rundown, revision, rundownId: rundown.id });

  return rundownResult;
}

/**
 * Clones an entry, ensuring that all dependencies are preserved
 * Handles cloning children if the entry is a group
 * @throws if the entry to clone does not exist
 */
export async function cloneEntry(rundownId: string, entryId: EntryId, options: InsertOptions): Promise<Rundown> {
  assertSingleInsertAnchor(options);

  const { rundown, commit } = createTransaction({ rundownId, mutableRundown: true });
  assertInsertAnchorExists(rundown, options);
  const originalEntry = rundown.entries[entryId];

  if (!originalEntry) {
    throw new EntryNotFoundError('Could not find entry to clone');
  }

  rundownMutation.clone(rundown, originalEntry, resolveCloneAnchor(rundown, originalEntry, options));
  const { rundown: rundownResult, revision } = await commit();
  notifyChange({ target: RefetchKey.Rundown, revision, rundownId: rundown.id });

  return rundownResult;
}

/**
 * Copies entries from a rundown of the project into another
 * They keep the given order, a group lands beside the group of a nested anchor
 * @throws if any of the entries does not exist, and then nothing is pasted
 */
export async function pasteEntries(
  rundownId: string,
  { fromRundownId, ids, after, before, into }: PasteEntries,
): Promise<PasteResult> {
  const { rundown, commit } = createTransaction({ rundownId, mutableRundown: true });
  assertInsertAnchorExists(rundown, { after, before });
  const source =
    fromRundownId === rundown.id
      ? rundown
      : (createTransaction({ rundownId: fromRundownId }).rundown as Readonly<Rundown>);

  let anchor: CloneOptions = { after, before };
  if (into !== undefined) {
    anchor = { into: getGroup(rundown, into) };
  } else if (after === undefined && before === undefined) {
    // at the end, an entry on top could push the events after it, and a running show, to the next day
    const lastId = rundown.order.at(-1);
    anchor = lastId === undefined ? { before: true } : { after: lastId };
  }

  const pastedIds: EntryId[] = [];
  for (const id of ids) {
    const entry = source.entries[id];
    if (!entry) {
      throw new EntryNotFoundError(`Could not find entry ${id} to paste`);
    }
    const pasted = rundownMutation.clone(rundown, entry, resolveCloneAnchor(rundown, entry, anchor), source);
    pastedIds.push(pasted.id);
    anchor = { after: pasted.id };
  }

  const { rundown: rundownResult, revision } = await commit();
  notifyChange({ target: RefetchKey.Rundown, revision, rundownId: rundown.id });

  return { rundown: rundownResult, pastedIds };
}

function getGroup(rundown: Rundown, groupId: EntryId): OntimeGroup {
  const group = rundown.entries[groupId];
  if (!group || !isOntimeGroup(group)) {
    throw new InvalidEntryOperationError(`Entry with ID ${groupId} is not a group`);
  }
  return group;
}

/** Groups do not nest, a group anchored on a nested entry lands beside that entry's group */
export function resolveCloneAnchor(rundown: Readonly<Rundown>, entry: OntimeEntry, anchor: CloneOptions): CloneOptions {
  if (!isOntimeGroup(entry)) return anchor;
  if (anchor.into) return { after: anchor.into.id };

  const key = typeof anchor.after === 'string' ? 'after' : 'before';
  const anchorEntry = rundown.entries[anchor[key] as EntryId];
  if (!anchorEntry || isOntimeGroup(anchorEntry) || !anchorEntry.parent) return anchor;
  return { [key]: anchorEntry.parent };
}

/**
 *  Change a events duration to fit inside the group target
 */
export async function entryFitGroupDuration(rundownId: string, entryId: EntryId): Promise<Rundown> {
  const { rundown, commit } = createTransaction({ rundownId, mutableRundown: true });

  const entry = rundown.entries[entryId];

  if (!entry) {
    throw new EntryNotFoundError('Entry not found');
  }

  if (!isOntimeEvent(entry)) {
    throw new InvalidEntryOperationError('Entry must be an event');
  }

  const { parent } = entry;
  if (!parent) {
    throw new InvalidEntryOperationError('Entry must be in a group');
  }

  const group = rundown.entries[parent];

  if (!group) {
    throw new EntryNotFoundError('Group not found');
  }

  if (!isOntimeGroup(group)) {
    throw new InvalidEntryOperationError('Group is not a group');
  }

  const newDuration = getGroupFitDuration(entryId, group, rundown.entries, rundown.flatOrder);

  if (newDuration === null) {
    throw new InvalidEntryOperationError('Unable to fit a duration');
  }

  rundownMutation.edit(rundown, {
    id: entryId,
    duration: newDuration,
    timeEnd: calculateEnd(entry.timeStart, newDuration),
    timeStrategy: entry.timeStrategy,
  });
  const { rundown: rundownResult, revision } = await commit();
  notifyChange({ target: RefetchKey.Rundown, revision, rundownId: rundown.id });

  return rundownResult;
}

/**
 * Groups a list of entries into a new group
 */
export async function groupEntries(rundownId: string, entryIds: EntryId[]): Promise<Rundown> {
  const { rundown, commit } = createTransaction({ rundownId, mutableRundown: true });

  rundownMutation.group(rundown, entryIds);
  const { rundown: rundownResult, revision } = await commit();
  notifyChange({ target: RefetchKey.Rundown, revision, rundownId: rundown.id });

  return rundownResult;
}

/**
 * Deletes a group and moves all its children to the top level
 */
export async function ungroupEntries(rundownId: string, groupId: EntryId): Promise<Rundown> {
  const { rundown, commit } = createTransaction({ rundownId, mutableRundown: true });

  const group = rundown.entries[groupId];
  if (!group) {
    throw new EntryNotFoundError(`Group with ID ${groupId} not found or is not a group`);
  }
  if (!isOntimeGroup(group)) {
    throw new InvalidEntryOperationError(`Group with ID ${groupId} not found or is not a group`);
  }

  rundownMutation.ungroup(rundown, group);
  const { rundown: rundownResult, revision } = await commit();
  notifyChange({ target: RefetchKey.Rundown, revision, rundownId: rundown.id });

  return rundownResult;
}

/**
 * Adds a new custom field at the end of the project fields
 * @throws if the label is missing or invalid
 * @throws if the label already exists
 */
export async function createCustomField(newField: NewCustomField): Promise<Readonly<CustomFields>> {
  assertValidCustomFieldLabel(newField.label);

  const key = customFieldLabelToKey(newField.label);
  const { customFields, commit } = createTransaction({ mutableRundown: false, mutableCustomFields: true });

  if (findCustomField(customFields, key)) {
    throw new CustomFieldExistsError(newField.label);
  }

  // copy only the properties of the type, the request body could hold others
  const label = newField.label.trim();
  if (newField.type === 'option') {
    const options = readOptions(newField.options);
    customFieldMutation.add(customFields, { key, label, colour: newField.colour, type: 'option', options });
  } else {
    customFieldMutation.add(customFields, { key, label, colour: newField.colour, type: newField.type });
  }

  // Adding a custom field has no immediate implications on the rundown
  const { customFields: resultCustomFields } = await commit();

  notifyChange({ target: RefetchKey.CustomFields });

  return resultCustomFields;
}

/**
 * Reads options given by a user, refusing a list the parser would have to repair
 * @throws if the list is empty, or has repeated or overlong labels
 */
function readOptions(data: unknown): CustomFieldOption[] {
  if (!Array.isArray(data)) {
    throw new InvalidCustomFieldOptionsError('Add at least one option');
  }
  // check the labels as given, the parser drops repeated labels and shortens long ones, which would silently change them
  const givenLabels = data.filter((option) => typeof option?.label === 'string' && option.label.trim() !== '');
  const error = validateCustomFieldOptions(givenLabels);
  if (error) {
    throw new InvalidCustomFieldOptionsError(error);
  }
  return sanitiseCustomFieldOptions(data);
}

/**
 * The service owns the label rule, so HTTP and MCP callers share it
 */
function assertValidCustomFieldLabel(label: string) {
  const error = validateCustomFieldLabel(label);
  if (error) {
    throw new InvalidCustomFieldLabelError(error);
  }
}

/**
 * Applies a mutation to all rundowns other than the given loaded one
 * Each rundown is read, mutated and stored without yielding in between,
 * so a concurrent edit to a background rundown cannot be overwritten by a stale copy
 */
async function updateBackgroundRundowns(loadedRundownId: string, mutate: (rundown: Rundown) => void) {
  const projectRundowns = getDataProvider().getProjectRundowns();
  const writes: Promise<unknown>[] = [];
  for (const rundownId of Object.keys(projectRundowns)) {
    if (rundownId === loadedRundownId) continue;
    const backgroundRundown = cloneRundown(projectRundowns[rundownId]);
    mutate(backgroundRundown);
    // a rundown revision advances on every commit, as a transaction on a background rundown would
    backgroundRundown.revision += 1;
    // setRundown stores the rundown synchronously, only persisting is deferred
    writes.push(getDataProvider().setRundown(rundownId, backgroundRundown));
  }
  await Promise.all(writes);
}

/**
 * Edits an existing custom field
 * Only the label, the colour and the options can change
 * @throws if the field does not exist
 * @throws if the label is invalid or taken
 */
export async function editCustomField(key: CustomFieldKey, patch: CustomFieldPatch): Promise<Readonly<CustomFields>> {
  const { customFields, rundown, commit } = createTransaction({
    mutableRundown: true,
    mutableCustomFields: true,
  });

  const field = findCustomField(customFields, key);
  if (!field) {
    throw new CustomFieldNotFoundError(key);
  }

  const { options, valueChanges } = readOptionEdit(field, patch);

  if (patch.label !== undefined) {
    assertValidCustomFieldLabel(patch.label);
    const newKey = customFieldLabelToKey(patch.label);
    if (newKey !== key && findCustomField(customFields, newKey)) {
      throw new CustomFieldExistsError(patch.label);
    }
  }

  const { oldKey, newKey } = customFieldMutation.edit(customFields, key, {
    label: patch.label?.trim(),
    colour: patch.colour,
    options,
  });

  const didChangeKey = oldKey !== newKey;
  const didChangeValues = valueChanges.size > 0;
  const updateUsages = (target: Rundown) => {
    if (didChangeKey) customFieldMutation.renameUsages(target, oldKey, newKey);
    if (didChangeValues) customFieldMutation.changeOptionUsages(target, newKey, valueChanges);
  };

  // reassign references in the active rundown ...
  updateUsages(rundown);

  // ... and in the background rundowns
  // they are stored before the commit, so the write with the new key also holds their renamed values
  // otherwise a project saved in between would lose them, as the next load drops values of unknown keys
  let backgroundWrites: Promise<void> = Promise.resolve();
  if (didChangeKey || didChangeValues) {
    backgroundWrites = updateBackgroundRundowns(rundown.id, updateUsages);
  }

  const { revision, customFields: resultCustomFields } = await commit();
  await backgroundWrites;
  const didChangeScriptSource = didChangeKey && (await renameScriptSourceUsage(oldKey, newKey));

  // schedule the side effects
  notifyChange({ target: RefetchKey.CustomFields });
  if (didChangeScriptSource) notifyChange({ target: RefetchKey.Teleprompter });
  notifyChange({ target: RefetchKey.Rundown, revision });

  return resultCustomFields;
}

/**
 * Reads the options of a field edit, and what the edit does to entry values
 * @throws if the edit gives options to a field which takes none, starts from options changed since, or renames wrongly
 */
function readOptionEdit(
  field: CustomField,
  patch: CustomFieldPatch,
): { options?: CustomFieldOption[]; valueChanges: Map<string, string> } {
  if (!patch.options) {
    if (patch.renamedOptions !== undefined) {
      throw new InvalidCustomFieldOptionsError('Renamed options need the new options list');
    }
    return { valueChanges: new Map() };
  }

  const options = readOptions(patch.options);
  if (field.type !== 'option') {
    throw new InvalidCustomFieldOptionsError('Only option fields have options');
  }
  // the edit was made against these labels, a form left open must not undo options added since
  if (patch.previousOptions !== undefined && !hasOptionLabels(field.options, patch.previousOptions)) {
    throw new InvalidCustomFieldOptionsError('The options were changed elsewhere, reopen the field to see them');
  }
  const renames = readRenames(field.options, patch.renamedOptions);
  return { options, valueChanges: getOptionValueChanges(field.options, options, renames) };
}

/**
 * Whether the options have exactly these labels, in this order
 */
function hasOptionLabels(options: CustomFieldOption[], labels: unknown): boolean {
  if (!Array.isArray(labels) || labels.length !== options.length) return false;
  return options.every((option, index) => option.label === labels[index]);
}

/**
 * Reads the renames of an edit, old label to new label
 * @throws if the renames are not a map, or name a label which is not an option, as it would read as a removal
 */
function readRenames(currentOptions: CustomFieldOption[], renamed: unknown = {}): Map<string, string> {
  if (typeof renamed !== 'object' || renamed === null) {
    throw new InvalidCustomFieldOptionsError('Renamed options must map old labels to new labels');
  }
  const renames = new Map<string, string>();
  for (const [oldLabel, newLabel] of Object.entries(renamed)) {
    const isOption = currentOptions.some((option) => option.label === oldLabel);
    if (typeof newLabel !== 'string' || !isOption) {
      throw new InvalidCustomFieldOptionsError(`"${oldLabel}" is not an option to rename`);
    }
    if (newLabel.trim().length > maxCustomFieldOptionLength) {
      throw new InvalidCustomFieldOptionsError(`Options can be at most ${maxCustomFieldOptionLength} characters`);
    }
    renames.set(oldLabel, newLabel.trim());
  }
  return renames;
}

/**
 * Finds what happens to the entry values of each current option
 * a renamed option moves its values to the new label, an option which leaves the list clears them
 * values which were never options are kept, they are not this edit's to change
 * @returns the labels which change, with their new value, empty to clear
 * @throws if an option is renamed to a label which is not in the new list
 */
function getOptionValueChanges(
  currentOptions: CustomFieldOption[],
  newOptions: CustomFieldOption[],
  renames: Map<string, string>,
): Map<string, string> {
  const newLabels = new Set(newOptions.map((option) => option.label));
  const changes = new Map<string, string>();
  for (const { label } of currentOptions) {
    const newLabel = renames.get(label);
    const isRenamed = newLabel !== undefined && newLabel !== label;

    if (!isRenamed) {
      if (!newLabels.has(label)) changes.set(label, '');
      continue;
    }
    if (!newLabels.has(newLabel)) {
      throw new InvalidCustomFieldOptionsError(`Cannot rename "${label}" to "${newLabel}"`);
    }
    changes.set(label, newLabel);
  }
  return changes;
}

/**
 * The teleprompter's script source is a usage of a custom field, renamed or reset with it
 * @returns whether the source changed
 */
async function renameScriptSourceUsage(oldKey: CustomFieldKey, newKey: CustomFieldKey | null): Promise<boolean> {
  const settings = getDataProvider().getTeleprompterSettings();
  const script = renameScriptSource(settings.script, oldKey, newKey);
  if (script === settings.script) return false;
  await getDataProvider().setTeleprompterSettings({ ...settings, script });
  return true;
}

/**
 * Deletes an existing custom field
 */
export async function deleteCustomField(key: CustomFieldKey): Promise<Readonly<CustomFields>> {
  const { customFields, rundown, commit } = createTransaction({
    mutableRundown: true,
    mutableCustomFields: true,
  });
  if (!findCustomField(customFields, key)) {
    return customFields;
  }

  // remove references in the active rundown
  customFieldMutation.removeUsages(rundown, key);

  // delete the old key
  customFieldMutation.remove(customFields, key);

  // remove references in the background rundowns, stored before the commit like a rename
  const backgroundWrites = updateBackgroundRundowns(rundown.id, (backgroundRundown) =>
    customFieldMutation.removeUsages(backgroundRundown, key),
  );

  const { revision, customFields: resultCustomFields } = await commit();
  await backgroundWrites;
  const didChangeScriptSource = await renameScriptSourceUsage(key, null);

  // schedule the side effects
  notifyChange({ target: RefetchKey.CustomFields });
  if (didChangeScriptSource) notifyChange({ target: RefetchKey.Teleprompter });
  notifyChange({ target: RefetchKey.Rundown, revision });

  return resultCustomFields;
}

/**
 * Sets the order of the project custom fields
 * Fields missing from the order stay at the end, so a field made by another client meanwhile is kept
 * @throws if a key is unknown or repeated
 */
export async function reorderCustomFields(order: CustomFieldKey[]): Promise<Readonly<CustomFields>> {
  const { customFields, commit } = createTransaction({
    mutableRundown: false,
    mutableCustomFields: true,
  });

  const hasRepeatedKeys = new Set(order).size !== order.length;
  const hasUnknownKeys = order.some((key) => !findCustomField(customFields, key));
  if (hasRepeatedKeys || hasUnknownKeys) {
    throw new InvalidCustomFieldOrderError();
  }
  customFieldMutation.reorder(customFields, order);

  // the order has no implications on the rundown
  const { customFields: resultCustomFields } = await commit();

  notifyChange({ target: RefetchKey.CustomFields });

  return resultCustomFields;
}

/**
 * Merges a set of custom fields into the project
 * A field with an existing key replaces it in its position, new fields are appended in the given order
 * Commits through the rundown cache so the in-memory custom fields stay in step with the persisted ones
 */
export async function mergeCustomFields(newCustomFields: CustomFields): Promise<Readonly<CustomFields>> {
  const { customFields, commit } = createTransaction({
    mutableRundown: false,
    mutableCustomFields: true,
  });
  customFieldMutation.merge(customFields, newCustomFields);

  // adding custom fields has no immediate implications on the rundown
  const { customFields: resultCustomFields } = await commit();

  notifyChange({ target: RefetchKey.CustomFields });

  return resultCustomFields;
}

export function isCurrentRundown(id: string) {
  return id === getCurrentRundownId();
}

/**
 * @throws if the provided id does not exist
 */
export async function loadRundown(id: string) {
  const dataProvider = getDataProvider();
  if (isCurrentRundown(id)) {
    return dataProvider.getProjectRundowns();
  }

  const rundown = getStoredRundown(id);
  const customField = dataProvider.getCustomFields();
  await initRundown(rundown, customField);
  return dataProvider.getProjectRundowns();
}

/**
 * Sets a new rundown in the cache and marks it as the currently loaded one.
 * Switching to a rundown always stops playback.
 */
export async function initRundown(
  rundown: Readonly<Rundown>,
  customFields: Readonly<CustomFields>,
  reload: boolean = false,
) {
  runtimeService.stop();
  const { revision } = rundownCache.init(rundown, customFields);
  logger.info(LogOrigin.Server, 'Rundown loaded', { rundown: rundown.title || rundown.id });

  // a reload refetches everything, the rundown list included
  if (reload) {
    notifyChange({ target: RefetchKey.All });
  } else {
    notifyChange({ target: RefetchKey.Rundown, revision, rundownId: rundown.id });
    notifyChange({ target: RefetchKey.ProjectRundowns });
  }
  setLastLoadedRundown(rundown.id).catch((error) => {
    logger.error(LogOrigin.Server, 'Last rundown save failed', { error: getErrorMessage(error) });
  });
}

/**
 * Replaces a stored rundown, loaded or background, with a supplied one which keeps the target id
 * The supplied rundown is untrusted: it is parsed against the project custom fields and processed again
 * Replacing the loaded rundown is a change, not a switch: the runtime reconciles with it,
 * so playback continues while the loaded event can still play
 * @throws if the target rundown does not exist
 */
export async function replaceRundown(rundownId: string, incoming: Readonly<Rundown>) {
  const dataProvider = getDataProvider();
  const existing = getStoredRundown(rundownId);
  const customFields = dataProvider.getCustomFields();

  const parsed = parseRundown({ ...incoming, id: rundownId }, customFields);
  parsed.revision = existing.revision + 1;

  await replaceStoredRundown(parsed);

  notifyChange({ target: RefetchKey.Rundown, revision: parsed.revision, rundownId });
  // the rundown list shows titles and entry counts
  if (existing.title !== parsed.title || existing.flatOrder.length !== parsed.flatOrder.length) {
    notifyChange({ target: RefetchKey.ProjectRundowns });
  }
}

export async function createNewRundown(title: string) {
  const titleError = validateRundownTitle(title);
  if (titleError) throw new InvalidRundownTitleError(titleError);
  title = title.trim();

  const emptyRundown = makeNewRundown();
  emptyRundown.title = title;
  await getDataProvider().setRundown(emptyRundown.id, emptyRundown);

  const projectRundowns = getDataProvider().getProjectRundowns();

  notifyChange({ target: RefetchKey.ProjectRundowns });

  return projectRundowns;
}

/**
 * Renames an existing rundown
 * @throws if the provided id does not exist
 */
export async function renameRundown(id: string, title: string) {
  const titleError = validateRundownTitle(title);
  if (titleError) throw new InvalidRundownTitleError(titleError);
  title = title.trim();

  const { rundown, commit } = createTransaction({ rundownId: id, mutableRundown: true });

  if (rundown.title === title) {
    return getDataProvider().getProjectRundowns();
  }

  rundown.title = title;

  const { revision } = await commit();
  notifyChange({ target: RefetchKey.Rundown, revision, rundownId: id });
  notifyChange({ target: RefetchKey.ProjectRundowns });

  return getDataProvider().getProjectRundowns();
}

/**
 * Duplicates an existing rundown without making it the loaded one
 * @throws if the provided id does not exist
 */
export async function duplicateExistingRundown(id: string) {
  const dataProvider = getDataProvider();
  const rundown = getStoredRundown(id);

  const duplicatedRundown: Rundown = cloneRundown(rundown);
  duplicatedRundown.id = generateId();
  duplicatedRundown.title = getDuplicatedRundownTitle(rundown.title);
  duplicatedRundown.revision = 0;

  await dataProvider.setRundown(duplicatedRundown.id, duplicatedRundown);

  notifyChange({ target: RefetchKey.ProjectRundowns });

  return dataProvider.getProjectRundowns();
}

/**
 * Validates an imported rundown against the resulting custom fields, then commits those custom
 * fields. The rundown is validated before the custom-field mutation, so a payload that fails
 * validation cannot leave a partial custom-field write behind.
 * @throws if the rundown or custom fields fail validation
 */
async function parseImportAndCommitCustomFields(
  source: Readonly<Rundown>,
  incomingCustomFields: CustomFields,
): Promise<Rundown> {
  const dataProvider = getDataProvider();
  const parsedCustomFields = parseCustomFields({ customFields: incomingCustomFields });
  const mergedCustomFields = mergeCustomFieldList(dataProvider.getCustomFields(), parsedCustomFields);
  const parsed = parseRundown(source, mergedCustomFields);
  await mergeCustomFields(parsedCustomFields);
  return parsed;
}

/**
 * Applies an imported rundown onto an existing rundown, keeping the existing identity while
 * taking structure and order from the incoming data.
 * - 'override' replaces all content with the incoming data
 * - 'merge' updates matched entries with only the fields the spreadsheet provided, keeping the rest
 *   (e.g. automations) from the existing entry
 *
 * When targeting the loaded rundown this is treated as a change, not a switch, so playback is
 * maintained when the playing event survives.
 * @throws if the target rundown does not exist
 */
export async function applyImportToRundown(
  strategy: RundownImportMergeStrategy,
  targetRundownId: string,
  incomingRundown: Rundown,
  incomingCustomFields: CustomFields,
  providedFields: ImportedFields,
): Promise<ProjectRundowns> {
  const dataProvider = getDataProvider();
  // throws if the rundown was deleted between preview and apply
  const existing = getStoredRundown(targetRundownId);

  const source =
    strategy === 'merge'
      ? mergeRundownPreservingFields(incomingRundown, existing, providedFields)
      : { ...incomingRundown, id: existing.id, title: existing.title };
  const parsed = await parseImportAndCommitCustomFields(source, incomingCustomFields);
  await replaceRundown(targetRundownId, parsed);

  return dataProvider.getProjectRundowns();
}

/**
 * Creates a new rundown from an imported rundown and loads it,
 * so the user immediately sees the imported data.
 * Loading a rundown stops playback (as with any rundown switch).
 */
export async function createRundownFromImport(
  incomingRundown: Rundown,
  incomingCustomFields: CustomFields,
): Promise<ProjectRundowns> {
  const dataProvider = getDataProvider();

  // assign a fresh id so we never collide with an existing rundown
  const parsed = await parseImportAndCommitCustomFields({ ...incomingRundown, id: generateId() }, incomingCustomFields);
  parsed.revision = 0;

  // initRundown persists the new rundown, makes it the loaded rundown and notifies clients
  await initRundown(parsed, dataProvider.getCustomFields(), true);

  return dataProvider.getProjectRundowns();
}

/**
 * Deletes a rundown
 * @throws if attempting to delete the loaded rundown or the last rundown in the project
 */
export async function deleteRundown(id: string) {
  if (isCurrentRundown(id)) {
    throw new RundownDeleteConflictError('Cannot delete loaded rundown');
  }

  const dataProvider = getDataProvider();
  if (Object.keys(dataProvider.getProjectRundowns()).length <= 1) {
    throw new RundownDeleteConflictError('Cannot delete the last rundown');
  }

  // throws if the rundown does not exist
  getStoredRundown(id);

  const projectRundowns = await dataProvider.deleteRundown(id);

  notifyChange({ target: RefetchKey.ProjectRundowns });

  return projectRundowns;
}
