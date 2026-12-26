import {
  NewCustomField,
  EntryId,
  EventPostPayload,
  InsertOptions,
  OntimeEntry,
  OntimeGroup,
  PatchWithId,
  ProjectRundowns,
  Rundown,
  SupportedEntry,
} from 'ontime-types';
import { customFieldLabelToKey } from 'ontime-utils';

import { writeCssFile } from '../api-data/assets/assets.service.js';
import { getCurrentRundownId, getProcessedRundown, getProjectCustomFields } from '../api-data/rundown/rundown.dao.js';
import {
  addEntry,
  batchEditEntries,
  createCustomField,
  deleteEntries,
  editEntry,
  groupEntries,
  reorderEntry,
  ungroupEntries,
} from '../api-data/rundown/rundown.service.js';
import { normalisedToRundownArray } from '../api-data/rundown/rundown.utils.js';
import { setOverrideStyles } from '../api-data/view-settings/viewSettings.dao.js';
import { InvalidInputError, NotFoundError } from '../middleware/errors.js';
import { type EntryFieldArgs, fieldsByType } from './mcp.schema.js';

type TargetRundownArgs = { rundownId?: string };
type GroupFieldArgs = Pick<EntryFieldArgs, 'title' | 'note' | 'colour' | 'targetDuration' | 'custom'>;
export type CreateEntryArgs = EntryFieldArgs & InsertOptions & TargetRundownArgs & { type?: `${SupportedEntry}` };
export type BatchCreateEntryArgs = Omit<CreateEntryArgs, 'rundownId'> & { children?: BatchCreateEntryArgs[] };

/**
 * An entry stores any field it is patched with, so a field of another type would corrupt it
 * @throws {InvalidInputError} naming the fields the entry does not have
 */
function assertFieldsOfType(type: `${SupportedEntry}`, fields: EntryFieldArgs) {
  const allowed = fieldsByType[type];
  const unknown = Object.keys(fields).filter((field) => !allowed.includes(field));
  if (unknown.length > 0) {
    throw new InvalidInputError(`Not a field of a ${type}: ${unknown.join(', ')}. Use: ${allowed.join(', ')}.`);
  }
  // only a delay can move the schedule backwards, a negative event would run for most of a day
  if (type !== SupportedEntry.Delay && fields.duration !== undefined && fields.duration < 0) {
    throw new InvalidInputError('duration cannot be negative');
  }
}

/** The rundown service skips ids it does not know, which an agent would read as done */
function assertKnownEntries({ entries }: Readonly<Rundown>, ids: EntryId[]) {
  const unknown = ids.filter((id) => !entries[id]);
  if (unknown.length > 0) throw new NotFoundError(`No entry with id ${unknown.join(', ')}`);
}

export function resolveTargetRundownId(args: TargetRundownArgs): string {
  return args.rundownId ?? getCurrentRundownId();
}

export function getTargetMeta(rundownId: string) {
  const loaded = rundownId === getCurrentRundownId();
  return { rundownId, loaded };
}

export function getRundownById(rundownId?: string): Readonly<Rundown> {
  return getProcessedRundown(rundownId ?? getCurrentRundownId());
}

export function findEntry(args: TargetRundownArgs & { id?: EntryId; cue?: string }): OntimeEntry | undefined {
  const rundown = getRundownById(args.rundownId);
  if (args.id) {
    return rundown.entries[args.id];
  }
  if (args.cue) {
    return Object.values(rundown.entries).find((entry) => 'cue' in entry && entry.cue === args.cue);
  }
}

export function toRundownList(projectRundowns: Readonly<ProjectRundowns>) {
  return { loaded: getCurrentRundownId(), rundowns: normalisedToRundownArray(projectRundowns) };
}

export function assertKnownCustomFields(...customValues: Array<EntryFieldArgs['custom'] | undefined>) {
  const customFields = getProjectCustomFields();
  const knownKeys = new Set(customFields.map((field) => field.key));
  const unknownKeys = new Set<string>();

  for (const custom of customValues) {
    if (!custom) continue;
    for (const key of Object.keys(custom)) {
      if (!knownKeys.has(key)) {
        unknownKeys.add(key);
      }
    }
  }

  if (unknownKeys.size > 0) {
    const missing = [...unknownKeys].join(', ');
    const available = [...knownKeys];
    const hint =
      available.length > 0 ? `Available keys: ${available.join(', ')}.` : 'No custom fields are defined yet.';

    // keys are case-sensitive; a near-miss on casing is the most common mistake
    const suggestions = [...unknownKeys]
      .map((key) => {
        const match = available.find((existing) => existing.toLowerCase() === key.toLowerCase());
        return match ? `"${key}" → "${match}"` : null;
      })
      .filter(Boolean);
    const caseHint =
      suggestions.length > 0 ? ` Keys are case-sensitive — did you mean: ${suggestions.join(', ')}?` : '';

    throw new InvalidInputError(
      `Unknown custom field key(s): ${missing}. ${hint}${caseHint} ` +
        `Call ontime_create_custom_field with { label, type, colour } to create a missing field — ` +
        `the key is auto-derived from the label (spaces → underscores, e.g. label "Mix Output" → key "Mix_Output").`,
    );
  }
}

/** Translates tool arguments into the payload consumed by rundown.service addEntry */
export function toEntryPayload(args: CreateEntryArgs): EventPostPayload {
  const { type = SupportedEntry.Event, after, before } = args;
  const insertOptions = {
    ...(after !== undefined ? { after } : {}),
    ...(before !== undefined ? { before } : {}),
  };

  switch (type) {
    case SupportedEntry.Delay:
      return { type: SupportedEntry.Delay, duration: args.duration, ...insertOptions };
    case SupportedEntry.Milestone: {
      const { cue, title, note, colour, custom } = args;
      return { type: SupportedEntry.Milestone, cue, title, note, colour, custom, ...insertOptions };
    }
    case SupportedEntry.Group:
      // group creation currently only accepts a title, see generateEvent in rundown.utils.ts
      return { type: SupportedEntry.Group, title: args.title, ...insertOptions };
    case SupportedEntry.Event: {
      const { type: _type, rundownId: _rundownId, after: _after, before: _before, ...eventFields } = args;
      return { type: SupportedEntry.Event, ...eventFields, ...insertOptions };
    }
    default:
      throw new InvalidInputError(`Invalid entry type: ${String(type)}`);
  }
}

function toGroupPatch(args: CreateEntryArgs, id: EntryId): PatchWithId<OntimeGroup> | null {
  const patch: PatchWithId<OntimeGroup> = { id };

  if (args.title !== undefined) patch.title = args.title;
  if (args.note !== undefined) patch.note = args.note;
  if (args.colour !== undefined) patch.colour = args.colour;
  if (args.targetDuration !== undefined) patch.targetDuration = args.targetDuration;
  if (args.custom !== undefined) patch.custom = args.custom;

  return Object.keys(patch).length > 1 ? patch : null;
}

async function updateCreatedGroup(rundownId: string, args: CreateEntryArgs, entry: OntimeEntry): Promise<OntimeEntry> {
  if (args.type !== SupportedEntry.Group) {
    return entry;
  }

  const patch = toGroupPatch(args, entry.id);
  if (!patch) {
    return entry;
  }

  return editEntry(rundownId, patch);
}

/** @throws {InvalidInputError} if the entry is given fields of another type */
function assertCreateFields({ type, rundownId: _, after: __, before: ___, ...fields }: CreateEntryArgs) {
  assertFieldsOfType(type ?? SupportedEntry.Event, fields);
}

export async function createEntryForMcp(args: CreateEntryArgs) {
  assertCreateFields(args);
  assertKnownCustomFields(args.custom);
  const rundownId = resolveTargetRundownId(args);
  const createdEntry = await addEntry(rundownId, toEntryPayload(args));
  const entry = await updateCreatedGroup(rundownId, args, createdEntry);
  return { target: getTargetMeta(rundownId), entry };
}

export async function updateEntryForMcp(args: EntryFieldArgs & TargetRundownArgs & { id: EntryId }) {
  assertKnownCustomFields(args.custom);
  const rundownId = resolveTargetRundownId(args);
  const { rundownId: _rundownId, id, ...fields } = args;
  const currentEntry = getRundownById(rundownId).entries[id];
  if (currentEntry) assertFieldsOfType(currentEntry.type, fields);
  const entry = await editEntry(rundownId, { ...fields, id } as PatchWithId);
  return { target: getTargetMeta(rundownId), entry };
}

export async function deleteEntriesForMcp(args: TargetRundownArgs & { ids: EntryId[] }) {
  const rundownId = resolveTargetRundownId(args);
  assertKnownEntries(getRundownById(rundownId), args.ids);
  const rundown = await deleteEntries(rundownId, args.ids);
  return { target: getTargetMeta(rundownId), deleted: args.ids, order: rundown.order };
}

export async function reorderEntryForMcp(
  args: TargetRundownArgs & { entryId: EntryId; destinationId: EntryId; order: 'before' | 'after' | 'insert' },
) {
  const rundownId = resolveTargetRundownId(args);
  const rundown = await reorderEntry(rundownId, args.entryId, args.destinationId, args.order);
  return { target: getTargetMeta(rundownId), order: rundown.order };
}

export async function groupEntriesForMcp(args: GroupFieldArgs & TargetRundownArgs & { ids: EntryId[] }) {
  assertKnownCustomFields(args.custom);
  const rundownId = resolveTargetRundownId(args);
  const rundown = getRundownById(rundownId);

  if (new Set(args.ids).size !== args.ids.length) {
    throw new InvalidInputError('Give each entry ID once.');
  }
  assertKnownEntries(rundown, args.ids);

  for (const id of args.ids) {
    const entry = rundown.entries[id];
    if (entry.type === SupportedEntry.Group) {
      throw new InvalidInputError(`Cannot group group entry ${id}. Groups cannot be nested.`);
    }
    if ('parent' in entry && entry.parent) {
      throw new InvalidInputError(`Cannot group nested entry ${id}. Move it out of its group first.`);
    }
  }

  const updatedRundown = await groupEntries(rundownId, args.ids);
  const group = Object.values(updatedRundown.entries).find(
    (entry): entry is OntimeGroup =>
      entry.type === SupportedEntry.Group && args.ids.every((id) => entry.entries.includes(id)),
  );

  if (!group) {
    throw new Error('Group operation did not create a group for the provided entries.');
  }

  const patch = toGroupPatch(args, group.id);
  const entry = patch ? await editEntry(rundownId, patch) : group;

  return { target: getTargetMeta(rundownId), entry, order: updatedRundown.order };
}

export async function ungroupEntryForMcp(args: TargetRundownArgs & { id: EntryId }) {
  const rundownId = resolveTargetRundownId(args);
  const rundown = getRundownById(rundownId);
  const entry = rundown.entries[args.id];

  if (!entry || entry.type !== SupportedEntry.Group) {
    throw new NotFoundError(`Group with ID ${args.id} not found or is not a group`);
  }

  const updatedRundown = await ungroupEntries(rundownId, args.id);
  return { target: getTargetMeta(rundownId), ungrouped: args.id, order: updatedRundown.order };
}

export async function batchCreateEntriesForMcp(
  args: TargetRundownArgs & InsertOptions & { entries: BatchCreateEntryArgs[] },
) {
  const { entries, after, before } = args;
  validateBatchCreateEntries(entries);
  const allEntries = flattenBatchCreateEntries(entries);
  assertKnownCustomFields(...allEntries.map((entry) => entry.custom));
  const rundownId = resolveTargetRundownId(args);
  let previousId: EntryId | undefined;
  const created: OntimeEntry[] = [];

  for (const entryArgs of entries) {
    const firstInsertOptions =
      created.length === 0
        ? {
            ...(after !== undefined ? { after } : {}),
            ...(before !== undefined ? { before } : {}),
          }
        : undefined;
    // eslint-disable-next-line no-await-in-loop -- top-level entries chain after the previously created one
    const entry = await createBatchEntry(rundownId, entryArgs, previousId, undefined, firstInsertOptions);
    created.push(...entry.created);
    previousId = entry.entry.id;
  }

  return { target: getTargetMeta(rundownId), created };
}

function flattenBatchCreateEntries(entries: BatchCreateEntryArgs[]): BatchCreateEntryArgs[] {
  return entries.flatMap((entry) => [entry, ...flattenBatchCreateEntries(entry.children ?? [])]);
}

function validateBatchCreateEntries(entries: BatchCreateEntryArgs[], insideGroup = false) {
  for (const entry of entries) {
    if (insideGroup && entry.type === SupportedEntry.Group) {
      throw new InvalidInputError('Cannot create a group inside another group.');
    }

    if (entry.children?.length && entry.type !== SupportedEntry.Group) {
      throw new InvalidInputError('Only group entries can have children.');
    }

    const { children: _children, ...fields } = entry;
    assertCreateFields(fields);
    validateBatchCreateEntries(entry.children ?? [], entry.type === SupportedEntry.Group);
  }
}

async function createBatchEntry(
  rundownId: string,
  entryArgs: BatchCreateEntryArgs,
  previousId?: EntryId,
  parentId?: EntryId,
  firstInsertOptions?: InsertOptions,
): Promise<{ entry: OntimeEntry; created: OntimeEntry[] }> {
  if (parentId && entryArgs.type === SupportedEntry.Group) {
    throw new InvalidInputError('Cannot create a group inside another group.');
  }

  const { children: _children, ...createArgs } = entryArgs;
  const payload = toEntryPayload(createArgs);
  const insertOptions = {
    ...(previousId !== undefined ? { after: previousId } : {}),
    ...(parentId !== undefined ? { parent: parentId } : {}),
    ...(previousId === undefined ? firstInsertOptions : {}),
  };

  const createdEntry = await addEntry(rundownId, { ...payload, ...insertOptions } as EventPostPayload);
  const entry = await updateCreatedGroup(rundownId, createArgs, createdEntry);
  const created = [entry];

  if (entryArgs.children?.length) {
    if (entry.type !== SupportedEntry.Group) {
      throw new InvalidInputError('Only group entries can have children.');
    }

    let previousChildId: EntryId | undefined;
    for (const childArgs of entryArgs.children) {
      // eslint-disable-next-line no-await-in-loop -- each entry chains after the previously created one
      const child = await createBatchEntry(rundownId, childArgs, previousChildId, entry.id);
      created.push(...child.created);
      previousChildId = child.entry.id;
    }
  }

  return { entry, created };
}

export async function batchUpdateEntriesForMcp(args: TargetRundownArgs & { ids: EntryId[]; data: EntryFieldArgs }) {
  assertKnownCustomFields(args.data.custom);
  const rundownId = resolveTargetRundownId(args);
  const current = getRundownById(rundownId);
  assertKnownEntries(current, args.ids);
  for (const id of args.ids) {
    assertFieldsOfType(current.entries[id].type, args.data);
  }
  const rundown = await batchEditEntries(rundownId, args.ids, args.data);
  return { target: getTargetMeta(rundownId), updated: args.ids, order: rundown.order };
}

export async function createCustomFieldForMcp(args: NewCustomField) {
  const key = customFieldLabelToKey(args.label);
  // agents tend to recreate fields with different casing, point them at the existing key
  const existingFields = getProjectCustomFields();
  const clash = existingFields.find((existing) => existing.key.toLowerCase() === key.toLowerCase());
  if (clash) {
    throw new InvalidInputError(
      `A custom field with key "${clash.key}" (label "${clash.label}") already exists. ` +
        `Reuse it in entry.custom["${clash.key}"] instead of creating a duplicate, or pick a clearly different label.`,
    );
  }

  return createCustomField(args);
}

const cssOverrideMaxLength = 64_000;
// Views often run without internet access. Catch common remote loads in agent output;
// this is a best-effort check, not a security boundary. The settings editor accepts any CSS.
const remoteCssPattern = /@import|url\(\s*['"]?\s*(?:https?:)?\/\//i;

/** Resolves comments and escapes, so they cannot hide a remote load from remoteCssPattern */
function normaliseCss(css: string): string {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\\([0-9a-f]{1,6})\s?/gi, (_, hex: string) => String.fromCodePoint(Math.min(parseInt(hex, 16), 0x10ffff)))
    .replace(/\\(.)/gs, '$1');
}

export async function setCssOverrideForMcp({ css, enabled = true }: { css: string; enabled?: boolean }) {
  if (css.length > cssOverrideMaxLength) {
    throw new InvalidInputError(`css must be at most ${cssOverrideMaxLength} characters`);
  }
  if (remoteCssPattern.test(normaliseCss(css))) {
    throw new InvalidInputError('css cannot use @import or remote url() references');
  }

  // switch off before writing, so screens never show css that is meant to be off
  if (!enabled) await setOverrideStyles(false);
  await writeCssFile(css);
  if (enabled) await setOverrideStyles(true);
}
