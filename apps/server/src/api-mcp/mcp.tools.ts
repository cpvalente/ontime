import type { CallToolResult } from '@modelcontextprotocol/server';
import { Access, type AccessScope, LogOrigin, type NewCustomField, type ProjectData } from 'ontime-types';
import { customFieldTypes } from 'ontime-utils';
import { z } from 'zod';

import * as logger from '../api-data/logs/logs.service.js';
import { editCurrentProjectData, getProjectData } from '../api-data/project-data/projectData.dao.js';
import { projectDataSchema } from '../api-data/project-data/projectData.validation.js';
import { projectNameSchema } from '../api-data/projects/projects.validation.js';
import { getProjectCustomFields, getRundownMetadata } from '../api-data/rundown/rundown.dao.js';
import {
  createNewRundown,
  deleteCustomField,
  deleteRundown,
  duplicateExistingRundown,
  editCustomField,
  loadRundown,
  renameRundown,
  reorderCustomFields,
} from '../api-data/rundown/rundown.service.js';
import { getDataProvider } from '../classes/data-provider/DataProvider.js';
import { InvalidInputError, NotFoundError } from '../middleware/errors.js';
import { makeNewProject } from '../models/dataModel.js';
import {
  createProjectWithPatch,
  deleteProject,
  duplicateProject,
  getProjectList,
  loadProject,
  renameProject,
} from '../services/project-service/project.service.js';
import { getEditEffect, getStructureEffect, includesLive } from './mcp.guard.js';
import { anchorFields, batchEntrySchema, entrySchema, groupFields, rundownIdField, typeField } from './mcp.schema.js';
import {
  batchCreateEntriesForMcp,
  batchUpdateEntriesForMcp,
  createCustomFieldForMcp,
  createEntryForMcp,
  deleteEntriesForMcp,
  findEntry,
  getRundownById,
  groupEntriesForMcp,
  reorderEntryForMcp,
  setCssOverrideForMcp,
  toRundownList,
  ungroupEntryForMcp,
  updateEntryForMcp,
} from './mcp.service.js';
import {
  CHARACTER_LIMIT,
  READ,
  WRITE,
  WRITE_DESTRUCTIVE,
  WRITE_IDEM,
  defineTool,
  err,
  type Tool,
} from './mcp.toolkit.js';
import { customViewTools } from './tools/customViews.tools.js';
import { liveStatusTools } from './tools/liveStatus.tools.js';
import { operationsTools } from './tools/operations.tools.js';
import { projectionTools } from './tools/projection.tools.js';
import { reportTools } from './tools/report.tools.js';
import { translationTools } from './tools/translations.tools.js';
import { urlPresetTools } from './tools/urlPresets.tools.js';

const fieldOptions = z
  .array(z.strictObject({ label: z.string(), colour: z.string().default('') }))
  .optional()
  .describe(
    'The full list of choices of an "option" field, in display order, e.g. [{ "label": "Ready", "colour": "#339E4E" }, { "label": "Hold", "colour": "" }]. colour is a hex colour or "" for none.',
  );

const projectId = z.string().describe('Project id, from ontime_list_projects');

// ---- Tools ----
// Each tool is a thin translation: it maps the arguments to a call into an existing service.
// Business logic belongs in the services.
const tools: readonly Tool[] = [
  // --- Rundown read ---
  defineTool({
    name: 'ontime_get_rundown',
    description:
      'Get a rundown. Returns { order: EntryId[], entries: { [id]: OntimeEntry } }. If the rundown exceeds 25 000 chars, returns only the order array with a warning — fetch individual entries with ontime_get_entry.',
    annotations: READ,
    input: rundownIdField,
    run: ({ rundownId }) => {
      const { id, order, entries } = getRundownById(rundownId);
      const { length } = JSON.stringify({ order, entries });
      if (length > CHARACTER_LIMIT) {
        return {
          warning: `Rundown too large (${length} chars) — fetch individual entries with ontime_get_entry.`,
          truncated: true,
          rundownId: id,
          order,
        };
      }
      return { rundownId: id, order, entries };
    },
  }),
  defineTool({
    name: 'ontime_get_rundown_metadata',
    description:
      'Get cached metadata for the current rundown. Returns: totalDelay, totalDuration, totalDays, firstStart, lastEnd, flags (flagged entry IDs), playableEventOrder, timedEventOrder, flatEntryOrder.',
    annotations: READ,
    input: {},
    run: getRundownMetadata,
  }),
  defineTool({
    name: 'ontime_get_entry',
    description: 'Get a single entry by id or cue. Provide either id or cue (not both). Returns the full entry object.',
    annotations: READ,
    input: {
      ...rundownIdField,
      id: z.string().optional().describe('Entry ID (from rundown.entries key or entry.id)'),
      cue: z.string().optional().describe('Human-facing cue label'),
    },
    run: (args) => {
      if (!args.id && !args.cue) throw new InvalidInputError('Provide id or cue');
      const entry = findEntry(args);
      if (!entry) throw new NotFoundError(args.id ? `No entry with id ${args.id}` : `No entry with cue ${args.cue}`);
      return entry;
    },
  }),
  // --- Rundown mutations ---
  defineTool({
    name: 'ontime_create_entry',
    description:
      'Create a new entry. Omit after/before to append at the end. For type "event" provide title plus enough timing data for Ontime to infer a strategy: timeStart+duration calculates timeEnd, timeStart+timeEnd calculates duration and locks end, timeEnd+duration calculates timeStart, and all three prioritise duration. For "milestone" provide cue/title/note/colour and optional custom values using existing project custom field keys. For "delay" provide duration. For "group" provide title plus optional note/colour/custom/targetDuration.',
    annotations: WRITE,
    input: { ...rundownIdField, ...typeField, ...anchorFields, ...entrySchema.shape },
    onAir: ({ rundownId, after, before }) =>
      getStructureEffect(rundownId, [{ after, before }], 'adds an entry to the live rundown'),
    run: createEntryForMcp,
  }),
  defineTool({
    name: 'ontime_update_entry',
    description:
      'Update fields of an existing entry (event, milestone, delay or group). Only provided fields are changed. Event time fields (timeStart, timeEnd, duration) are reconciled server-side — you may provide any combination. Group fields: title, note, colour, custom, targetDuration. Delay field: duration. Milestone fields: cue, title, note, colour, custom. Custom values must use existing project custom field keys; adding a new custom field is a separate operation.',
    annotations: WRITE_DESTRUCTIVE,
    input: { ...rundownIdField, id: z.string().describe('ID of the entry to update'), ...entrySchema.shape },
    onAir: ({ rundownId, id, ...fields }) => getEditEffect(rundownId, [id], fields),
    run: updateEntryForMcp,
  }),
  defineTool({
    name: 'ontime_delete_entries',
    description: 'Delete one or more entries (events, milestones, delays, or groups).',
    annotations: WRITE_DESTRUCTIVE,
    input: { ...rundownIdField, ids: z.array(z.string()).describe('Array of entry IDs to delete') },
    onAir: ({ rundownId, ids }) =>
      getStructureEffect(
        rundownId,
        ids,
        includesLive(ids) ? 'deletes the live event and stops playback' : 'deletes entries of the live rundown',
      ),
    run: deleteEntriesForMcp,
  }),
  defineTool({
    name: 'ontime_reorder_entry',
    description:
      'Move an entry to a new position relative to another entry. Use before/after for sibling reordering; use insert for targeted moves into a group. For grouping several existing top-level entries, prefer ontime_group_entries.',
    annotations: WRITE_IDEM,
    input: {
      ...rundownIdField,
      entryId: z.string().describe('ID of the entry to move'),
      destinationId: z.string().describe('ID of the target entry (sibling or parent group)'),
      order: z
        .enum(['before', 'after', 'insert'])
        .describe('before/after: place as sibling; insert: place inside a group'),
    },
    onAir: ({ rundownId, entryId, destinationId, order }) => {
      // insert puts it last in the group
      const place = order === 'before' ? { before: destinationId } : { after: destinationId };
      return getStructureEffect(rundownId, [entryId, place], 'changes the order of the live rundown');
    },
    run: reorderEntryForMcp,
  }),
  defineTool({
    name: 'ontime_group_entries',
    description:
      'Create a group from existing top-level entries. Entries must be existing top-level non-group entries; groups cannot be nested. Optional title, note, colour, custom, and targetDuration are applied to the created group.',
    annotations: WRITE,
    input: {
      ...rundownIdField,
      ids: z.array(z.string()).min(1).describe('Existing top-level entry IDs to group'),
      ...groupFields,
    },
    onAir: ({ rundownId, ids }) => getStructureEffect(rundownId, ids, 'groups entries of the live rundown'),
    run: groupEntriesForMcp,
  }),
  defineTool({
    name: 'ontime_ungroup_entry',
    description: 'Dissolve a group by moving its children to the top level where the group was.',
    annotations: WRITE_DESTRUCTIVE,
    input: { ...rundownIdField, id: z.string().describe('Group entry ID to dissolve') },
    onAir: ({ rundownId, id }) => getStructureEffect(rundownId, [id], 'dissolves a group of the live rundown'),
    run: ungroupEntryForMcp,
  }),
  defineTool({
    name: 'ontime_batch_create_entries',
    description:
      'Create multiple entries, including groups with nested children. Use this for "build from agenda" flows to avoid many round trips. Entries are inserted in array order; omit after/before to append, or use them to position the first top-level entry. A group entry may include `children`; those entries are created inside the group in array order. Groups cannot be nested. For events, provide title plus enough timing data for Ontime to infer a strategy: timeStart+duration calculates timeEnd, timeStart+timeEnd calculates duration and locks end, timeEnd+duration calculates timeStart, and all three prioritise duration.',
    annotations: WRITE,
    input: {
      ...rundownIdField,
      ...anchorFields,
      entries: z.array(batchEntrySchema).describe('Array of entries to create, in desired order'),
    },
    onAir: ({ rundownId, after, before }) =>
      getStructureEffect(rundownId, [{ after, before }], 'adds entries to the live rundown'),
    run: batchCreateEntriesForMcp,
  }),
  defineTool({
    name: 'ontime_batch_update_entries',
    description:
      'Apply the same field values to multiple entries by ID. Use for bulk operations like recolouring all keynotes, skipping all breaks, or setting the same custom value on several entries. Custom values must use existing project custom field keys. Do not use for changes where each entry needs a different value, such as time shifts with different timeStart/timeEnd values; compute those per entry and call ontime_update_entry for each.',
    annotations: WRITE_DESTRUCTIVE,
    input: {
      ...rundownIdField,
      ids: z.array(z.string()).describe('Array of entry IDs to update'),
      data: entrySchema.describe('Partial entry fields to apply to every ID'),
    },
    onAir: ({ rundownId, ids, data }) => getEditEffect(rundownId, ids, data),
    run: batchUpdateEntriesForMcp,
  }),
  // --- Rundown management ---
  defineTool({
    name: 'ontime_list_rundowns',
    description:
      'List all rundowns in the current project. Returns rundown IDs and titles, plus the ID of the currently loaded one.',
    annotations: READ,
    input: {},
    run: () => toRundownList(getDataProvider().getProjectRundowns()),
  }),
  defineTool({
    name: 'ontime_create_rundown',
    description:
      'Create a new empty rundown in the current project. Does not switch to it — use ontime_load_rundown to activate.',
    annotations: WRITE,
    input: { title: z.string().describe('Title for the new rundown') },
    onAir: null,
    run: async ({ title }) => toRundownList(await createNewRundown(title)),
  }),
  defineTool({
    name: 'ontime_load_rundown',
    description:
      'Make a rundown the active rundown. This resets the runtime and clears playback state. To edit a background rundown, pass its rundownId to the entry tools instead of loading it.',
    annotations: WRITE_DESTRUCTIVE,
    input: { id: z.string().describe('Rundown ID to load') },
    onAir: 'stops playback and switches the live rundown',
    run: async ({ id }) => toRundownList(await loadRundown(id)),
  }),
  defineTool({
    name: 'ontime_rename_rundown',
    description: 'Rename an existing rundown',
    annotations: WRITE_IDEM,
    input: { id: z.string().describe('Rundown ID to rename'), title: z.string().describe('New title') },
    onAir: null,
    run: async ({ id, title }) => toRundownList(await renameRundown(id, title)),
  }),
  defineTool({
    name: 'ontime_delete_rundown',
    description: 'Delete a rundown (cannot delete the currently loaded rundown or the last remaining rundown)',
    annotations: WRITE_DESTRUCTIVE,
    input: { id: z.string().describe('Rundown ID to delete') },
    onAir: null,
    run: async ({ id }) => toRundownList(await deleteRundown(id)),
  }),
  defineTool({
    name: 'ontime_duplicate_rundown',
    description: 'Duplicate a rundown, creating a copy with a new ID. Does not switch to the copy.',
    annotations: WRITE,
    input: { id: z.string().describe('Rundown ID to duplicate') },
    onAir: null,
    run: async ({ id }) => toRundownList(await duplicateExistingRundown(id)),
  }),
  // --- Project ---
  defineTool({
    name: 'ontime_get_project_info',
    description:
      'Get current project metadata: title, description, url, info, logo, and custom header fields (array of { title, value, url }).',
    annotations: READ,
    input: {},
    run: getProjectData,
  }),
  defineTool({
    name: 'ontime_update_project_info',
    description: 'Update project metadata fields. All fields are optional — only provided fields are updated.',
    annotations: WRITE_DESTRUCTIVE,
    input: {
      title: projectDataSchema.shape.title.describe('Title of the show, as views show it. Not the name of the project'),
      description: projectDataSchema.shape.description.describe('Project description'),
      url: projectDataSchema.shape.url.describe('URL shown on viewer pages'),
      info: projectDataSchema.shape.info.describe('Info text shown on viewer pages'),
    },
    onAir: 'changes the title or information which views show',
    run: editCurrentProjectData,
  }),
  defineTool({
    name: 'ontime_set_css_override',
    description:
      'Change how the screens look (colours, fonts, sizes, hiding elements) by replacing the CSS override and turning it on or off. It applies at once to the display views and the operator view; per-screen URL options are safer when they cover the request. Read ontime://views/customise first and build on the current override it includes. After applying, describe the change in plain words and ask the user to check their screens. To undo, call again with the CSS and on/off state you read before the change.',
    annotations: WRITE_DESTRUCTIVE,
    input: {
      css: z.string().describe('Complete stylesheet that replaces the current override'),
      enabled: z
        .boolean()
        .optional()
        .describe("Whether the screens use the override. Default true; false shows Ontime's default look."),
    },
    onAir: 'changes how the screens look',
    run: async (args) => {
      await setCssOverrideForMcp(args);
      return { applied: true };
    },
  }),
  // --- Custom fields ---
  defineTool({
    name: 'ontime_get_custom_fields',
    description:
      'Get the project custom field definitions, in display order. Returns [{ key, label, type: "text"|"image"|"option", colour, options? }]; option fields list their choices as options: [{ label, colour }]. Keys are referenced in entry.custom[key]; an option field holds one of its option labels, exactly, or nothing.',
    annotations: READ,
    input: {},
    run: getProjectCustomFields,
  }),
  defineTool({
    name: 'ontime_create_custom_field',
    description:
      'Create a new project-level custom field definition. Custom fields add typed columns to every entry in all rundowns. The key is auto-derived from the label (spaces → underscores, e.g. "Camera Angle" → "Camera_Angle"). Creation is non-destructive — check ontime_get_custom_fields for an existing field covering the concept, and if none exists create directly without asking the user. Returns the updated field list, the new field is last; use its key in entry.custom.',
    annotations: WRITE,
    input: {
      label: z
        .string()
        .describe(
          'Human-readable label (letters, numbers and spaces, e.g. "Camera"). Determines the key. Reuse an existing field over creating near-duplicates like "Cam", "camera", "Cameras".',
        ),
      type: z
        .enum(customFieldTypes)
        .describe(
          'Field type — cannot be changed after creation. Use "text" for short text values; "image" for image URLs; "option" for a value picked from a fixed list, such as a status (give the list in options).',
        ),
      colour: z
        .string()
        .describe(
          'Hex colour (#RRGGBB) used to visually identify this column in the cuesheet — for department fields, match the department colour convention (see ontime://style-guide).',
        ),
      options: fieldOptions,
    },
    onAir: null,
    // the service checks that the options belong to the type
    run: (args) => createCustomFieldForMcp(args as NewCustomField),
  }),
  defineTool({
    name: 'ontime_update_custom_field',
    description:
      'Update a custom field label, colour or, for option fields, its options. Changing the label renames the derived key (spaces → underscores) and updates all entry references across all rundowns. options replaces the list; entries holding a removed option are cleared in all rundowns, so confirm removals with the user. Field type cannot be changed. Returns the updated field list.',
    annotations: WRITE_IDEM,
    input: {
      key: z.string().describe('Current field key (from ontime_get_custom_fields)'),
      label: z
        .string()
        .optional()
        .describe('New human-readable label (optional). Changes the derived key and cascades to all entries.'),
      colour: z.string().optional().describe('New hex colour (#RRGGBB) (optional)'),
      options: fieldOptions,
      renamedOptions: z
        .record(z.string(), z.string())
        .optional()
        .describe(
          'Old option label → new option label, for options renamed in this edit, e.g. { "Ready": "Standby" }. Requires options, which must contain each new label. Entry values follow the rename, but automation filters and external senders using the old label are not updated.',
        ),
      previousOptions: z
        .array(z.string())
        .optional()
        .describe(
          'The option labels read before this edit, in order, from ontime_get_custom_fields. The edit is refused if the options changed since, so options added by someone else are not removed.',
        ),
    },
    onAir: ({ label, options }) =>
      label === undefined && options === undefined
        ? null
        : 'changes a custom field in every entry, also in views and automations which use it',
    run: ({ key, ...patch }) => editCustomField(key, patch),
  }),
  defineTool({
    name: 'ontime_delete_custom_field',
    description:
      'Delete a custom field definition and remove its values from all entries in all rundowns. Destructive and cannot be undone — confirm with the user before calling.',
    annotations: WRITE_DESTRUCTIVE,
    input: { key: z.string().describe('Field key to delete (from ontime_get_custom_fields)') },
    onAir: 'deletes a custom field and its values, also from the views which show it',
    run: ({ key }) => deleteCustomField(key),
  }),
  defineTool({
    name: 'ontime_reorder_custom_fields',
    description:
      'Set the display order of the project custom fields (cuesheet, editors, views). Pass the keys in the new order; each key must exist and appear at most once; fields left out follow, in their current order. Non-destructive. Returns the updated field list.',
    annotations: WRITE_IDEM,
    input: { order: z.array(z.string()).describe('Field keys in the new order (from ontime_get_custom_fields)') },
    onAir: null,
    run: ({ order }) => reorderCustomFields(order),
  }),
  // --- Project management ---
  defineTool({
    name: 'ontime_list_projects',
    description:
      'List all projects. Returns the id, name, title, revision and time of update of each, and the id of the loaded project.',
    annotations: READ,
    input: {},
    run: getProjectList,
  }),
  defineTool({
    name: 'ontime_load_project',
    description: 'Load another project by id. Every screen switches to it, and playback stops.',
    annotations: WRITE_DESTRUCTIVE,
    input: { id: projectId },
    onAir: 'stops playback and switches the project',
    run: async ({ id }) => {
      await loadProject(id);
      return getProjectList();
    },
  }),
  defineTool({
    name: 'ontime_create_project',
    description:
      'Create an empty project and switch to it. To start from the setup of another show, use ontime_duplicate_project. Returns its id and name: a name which is taken gets a number.',
    annotations: WRITE,
    input: {
      name: projectNameSchema.describe('Name of the project, e.g. "my show"'),
      title: z.string().default('').describe('Title of the show, as views show it'),
      description: z.string().default('').describe('Optional project description'),
    },
    onAir: 'stops playback and switches to the new project',
    run: ({ name, title, description }) => {
      const project: ProjectData = { ...makeNewProject().project, title, description };
      return createProjectWithPatch(name, { project });
    },
  }),
  defineTool({
    name: 'ontime_rename_project',
    description:
      'Rename a project in the list of projects. The title which views show is changed with ontime_update_project_info.',
    annotations: WRITE_IDEM,
    input: { id: projectId, name: projectNameSchema.describe('New name of the project') },
    onAir: null,
    run: async ({ id, name }) => {
      await renameProject(id, name);
      return getProjectList();
    },
  }),
  defineTool({
    name: 'ontime_duplicate_project',
    description:
      'Copy a project with everything it owns under a new name, eg: to start a show from the setup of an earlier one. Returns the id and name of the copy. Does not switch to it: tools edit the loaded project, so load the copy before changing it.',
    annotations: WRITE,
    input: { id: projectId, name: projectNameSchema.describe('Name of the new copy') },
    onAir: null,
    run: ({ id, name }) => duplicateProject(id, name),
  }),
  defineTool({
    name: 'ontime_delete_project',
    description: 'Delete a project and everything it owns. It cannot be undone. Fails if the project is loaded.',
    annotations: WRITE_DESTRUCTIVE,
    input: { id: projectId },
    onAir: null,
    run: async ({ id }) => {
      await deleteProject(id);
      return getProjectList();
    },
  }),
  ...liveStatusTools,
  ...reportTools,
  ...projectionTools,
  ...urlPresetTools,
  ...translationTools,
  ...customViewTools,
  ...operationsTools,
];

/** The tools a session can call: read access only gets those which change nothing */
export function getToolDefinitions(scope: AccessScope): Tool['definition'][] {
  return tools
    .map(({ definition }) => definition)
    .filter(({ annotations }) => scope === Access.write || annotations.readOnlyHint);
}

/** What a call acted on, so the log can answer who changed an entry */
function getTarget(args: Record<string, unknown>): string | undefined {
  const target = args.id ?? args.ids ?? args.entryId ?? args.key ?? args.alias ?? args.slug;
  return target === undefined ? undefined : String(target);
}

// ---- Tool call dispatcher ----
export async function handleToolCall(
  name: string,
  args: Record<string, unknown>,
  scope: AccessScope,
  client?: string,
): Promise<CallToolResult> {
  const tool = tools.find(({ definition }) => definition.name === name);
  if (!tool) {
    return err(`Unknown tool: ${name}`);
  }
  const { readOnlyHint } = tool.definition.annotations;
  if (scope !== Access.write && !readOnlyHint) {
    return err(`${name} changes Ontime, and this connection can only read.`, 'read_only');
  }
  try {
    const result = await tool.call(args);
    if (!readOnlyHint) {
      logger.info(LogOrigin.Server, 'MCP change applied', {
        source: 'mcp',
        client,
        tool: name,
        id: getTarget(args),
        forced: args.force === true ? true : undefined,
      });
    }
    return result;
  } catch (error) {
    return err(error);
  }
}
