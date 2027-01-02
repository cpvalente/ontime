/**
 * Agent-facing Ontime MCP documentation.
 *
 * The shared tool arguments and the schema resource
 * (ONTIME_SCHEMA_MARKDOWN) are maintained here so tool descriptions, prompt guidance,
 * and the agent-readable reference document use the same wording.
 *
 * Canonical type definitions live in packages/types/src/definitions/core/OntimeEntry.ts.
 * Keep this file concise and update it when MCP-exposed fields change.
 */

import { EndAction, SupportedEntry, TimeStrategy, TimerType } from 'ontime-types';
import { dayInMs } from 'ontime-utils';
import { z } from 'zod';

// ---- Shared tool arguments ----

export const timeOfDaySchema = z
  .number()
  .min(0)
  .max(dayInMs - 1);

const textFields = {
  cue: z.string().describe('Short free-form cue label — ask the user what naming convention they prefer'),
  title: z.string().describe('Title shown in the rundown and views'),
  note: z.string().describe('Free-text note for production notes or references'),
  colour: z
    .string()
    .describe(
      'Hex colour (#RRGGBB) for visual grouping — ask the user what colour convention they use, and prefer the default Ontime palette from ontime://style-guide so colours match the editor swatches',
    ),
  custom: z
    .record(z.string(), z.string())
    .describe(
      'Custom field values keyed by project field key, e.g. { "Camera": "CAM 2" }. Keys are case-sensitive — get them with ontime_get_custom_fields, and create missing fields with ontime_create_custom_field.',
    ),
};

const eventSchema = z
  .strictObject({
    ...textFields,
    timeStart: timeOfDaySchema.describe('Event start time in ms from midnight (e.g. 09:00 = 32400000)'),
    timeEnd: timeOfDaySchema.describe('Event end time in ms from midnight'),
    duration: z.number().describe('Duration in ms. Delays: the schedule shift, negative for earlier'),
    skip: z.boolean().describe('If true, event is skipped during playback'),
    flag: z.boolean().describe('Mark the event as a critical operational marker — use sparingly for maximum impact'),
    timerType: z
      .enum(TimerType)
      .describe('count-down: countdown from duration; count-up: elapsed time; clock: wall clock; none: no timer shown'),
    endAction: z
      .enum(EndAction)
      .describe('Action when event ends: none = stop, load-next = cue next event, play-next = auto-start next event'),
    linkStart: z
      .boolean()
      .describe(
        "Link this event's start time to the previous playable event's end time. Linked events allow time changes to propagate through the rundown. Unlinking would prevent propagation and lock this event's start time to the schedule",
      ),
    countToEnd: z
      .boolean()
      .describe(
        'Advanced timing mode: countdown targets the scheduled timeEnd instead of the event duration. This can surprise operators when an event starts late or the schedule shifts; only set true after explaining the behaviour and confirming the user wants it. This can be useful for a deadline, where an event always needs to end at the schedule time, ie: a curfew or a broadcast window.',
      ),
    timeStrategy: z
      .enum(TimeStrategy)
      .describe(
        'How linked events adapt to an inherited start: lock-duration recalculates end, lock-end recalculates duration',
      ),
    timeWarning: z
      .number()
      .nullable()
      .describe(
        'ms remaining on the timer at which the event enters warning (e.g. 300000 = 5 min), null inherits the project threshold',
      ),
    timeDanger: z
      .number()
      .nullable()
      .describe(
        'ms remaining on the timer at which the event enters danger (e.g. 60000 = 1 min), null inherits the project threshold',
      ),
  })
  .partial();

const groupSchema = z
  .strictObject({
    title: textFields.title,
    note: textFields.note,
    colour: textFields.colour,
    custom: textFields.custom,
    targetDuration: z
      .number()
      .min(0)
      .nullable()
      .describe('Groups only: planned length of the group in ms, null for none'),
  })
  .partial();

/** The fields of a group which an agent can write */
export const groupFields = groupSchema.shape;

/** The fields of every entry type, assertFieldsOfType() checks which ones an entry has */
export const entrySchema = eventSchema.extend(groupFields);
export type EntryFieldArgs = z.output<typeof entrySchema>;

export const fieldsByType: Record<SupportedEntry, readonly string[]> = {
  [SupportedEntry.Event]: Object.keys(eventSchema.shape),
  [SupportedEntry.Milestone]: Object.keys(textFields),
  [SupportedEntry.Delay]: ['duration'],
  [SupportedEntry.Group]: Object.keys(groupFields),
};

export const typeField = {
  type: z
    .enum(SupportedEntry)
    .optional()
    .describe(
      'Defaults to event. event: timed show item; milestone: non-timed marker; delay: schedule shift; group: named container of entries',
    ),
};

export const batchEntrySchema = entrySchema.extend({
  ...typeField,
  children: z
    .array(eventSchema.extend({ type: z.enum(SupportedEntry).exclude(['Group']).optional() }))
    .optional()
    .describe('For group entries only: the entries to create inside this group, in order. Groups cannot be nested.'),
});

const anchorSchema = z.union([z.string(), z.literal(true)]).optional();
export const anchorFields = {
  after: anchorSchema.describe('Place after this entry ID, or true for the end'),
  before: anchorSchema.describe('Place before this entry ID, or true for the start'),
};

export const rundownIdField = {
  rundownId: z.string().optional().describe('Omit for the loaded rundown'),
};

// ---- Agent-readable schema document ----
// Served at ontime://schema. Agents read this once per session to orient themselves
// before issuing tool calls.

export const ONTIME_SCHEMA_MARKDOWN = `# Ontime data model

A concise reference for how Ontime structures rundowns, events, and related data.

## Project

A project is one show with everything it needs: its rundowns, custom fields, settings, automations, URL presets, logo, CSS override, translations and custom views. Nothing is shared between projects. One project is loaded at a time, and the tools read and change that one.
- The \`name\` is what the user picks in the list of projects. The \`title\` in the project info is what the views show.
- For a show like an earlier one, eg: next year's edition, offer to duplicate that project, load the copy and change it. Every screen shows the copy while it is loaded, so ask whether to load the earlier project again afterwards. Tell the user which names, dates and notes are still those of the earlier show. Create an empty project only when there is nothing to start from.
- To keep or move a project, the user exports it as an \`.ontime\` file and imports it in **Editor → Settings → Project → Projects**. There is no tool for it.

## Rundown

A rundown is an ordered list of entries rendered as a show schedule. A project can contain multiple rundowns; one is "loaded" at a time.

\`\`\`
Rundown {
  id: string
  title: string
  order: EntryId[]       // top-level entry order
  flatOrder: EntryId[]   // includes entries nested in groups
  entries: { [id: EntryId]: OntimeEntry }
  revision: number
}
\`\`\`

## Entries

There are four entry types discriminated by \`type\`:

### \`event\` — OntimeEvent (a timed show item)
\`\`\`
{
  type: 'event'
  id: EntryId
  cue: string                // human-facing cue label
  title: string
  note: string
  colour: string             // hex, e.g. "#4A90D9"
  timeStart: number          // ms from midnight (09:00 = 32400000)
  timeEnd: number            // ms from midnight
  duration: number           // ms (= timeEnd - timeStart)
  delay: number              // delay accumulated from rundown delay entries
  dayOffset: number          // runtime calculated day offset from the rundown start schedule, increments when the rundown crosses midnight
  gap: number                // schedule gap between sequential playable events; negative gap means overlap
  timerType: 'count-down' | 'count-up' | 'clock' | 'none'
  endAction: 'none' | 'load-next' | 'play-next'
  linkStart: boolean         // chain start to previous event's end
  countToEnd: boolean        // advanced mode: counts to scheduled timeEnd instead of duration; confirm before enabling
  skip: boolean              // event is skipped during playback
  flag: boolean              // critical operational marker, shown in the editor and cuesheet
  timeStrategy: 'lock-duration' | 'lock-end'
  timeWarning: number | null // ms remaining to enter 'warning', null inherits the project threshold (time or % of duration)
  timeDanger: number | null  // ms remaining to enter 'danger', null inherits the project threshold (time or % of duration)
  custom: { [key: string]: string }   // custom field values
  triggers: AutomationTrigger[] // { id, cycle, automationId }, the automation to send on that lifecycle
  parent: EntryId | null     // parent group, when nested
  revision: number           // entry revision
}
\`\`\`

### \`delay\` — OntimeDelay (an announced change to the plan)
\`\`\`
{ type: 'delay', id, duration: number, parent: EntryId | null }
\`\`\`
It moves the entries after it until a gap or a count to end event absorbs it. It does not record running late, which is the runtime offset (\`ontime://guide/timing\`).

### \`group\` — OntimeGroup (nested container of entries)
\`\`\`
{
  type: 'group'
  id: EntryId
  title: string
  colour: string
  note: string
  entries: EntryId[]
  targetDuration: number | null
  custom: { [key: string]: string }
  timeStart: number | null     // calculated from nested entries (runtime)
  timeEnd: number | null       // calculated from nested entries (runtime)
  duration: number             // calculated from nested entries (runtime)
  isFirstLinked: boolean       // whether the first nested event is linked (runtime)
  revision: number
}
\`\`\`
MCP entry creation accepts title plus optional colour, note, custom values and targetDuration for groups. In batch creation, a group may also include \`children\` to create child events, milestones or delays inside the group. Groups cannot be nested.

For existing entries, use \`ontime_group_entries\` to create a group from top-level non-group entries, and \`ontime_ungroup_entry\` to dissolve a group back into top-level entries. Use \`ontime_reorder_entry\` only for targeted moves into, out of, or around an existing group.

### \`milestone\` — OntimeMilestone (marker with no timer)
\`\`\`
{ type: 'milestone', id, cue, title, note, colour, custom, parent: EntryId | null }
\`\`\`

## Time format
Ontime stores time values as **milliseconds from midnight (local)**. Convert user-facing times before calling tools: \`10:30\` means \`37800000\`, and a duration like \`45 min\` means \`2700000\`.

\`timeEnd\` may be lower than \`timeStart\` when an event crosses midnight; duration is calculated across the day boundary.

Examples:
- 09:00:00 = 32400000
- 09:30:00 = 34200000
- 14:15:00 = 51300000
- Duration of 45 min = 2700000

## Custom fields
Custom fields are project-scoped definitions. Get definitions at \`ontime://project/custom-fields\` or with \`ontime_get_custom_fields\`.
Events, milestones and groups store values at \`entry.custom[fieldKey]\`.

Managing field definitions:
- Read: \`ontime_get_custom_fields\` — returns \`[{ key, label, type, colour, options? }]\` in display order
- Create: \`ontime_create_custom_field { label, type, colour, options? }\` — key is auto-derived from label (spaces → underscores). Type \`option\` needs \`options: [{ label, colour }]\`.
- Rename/recolour: \`ontime_update_custom_field { key, label?, colour?, options?, renamedOptions? }\` — renaming the label changes the derived key and cascades to all entry references across all rundowns. \`options\` replaces an option field's list: options in \`renamedOptions\` move their values, removed options are cleared from every entry. Renaming an option does not update automation filters or external senders using the old label. Type cannot be changed.
- Delete: \`ontime_delete_custom_field { key }\` — removes the field definition and its values from every entry in all rundowns. Destructive, confirm first.
- Reorder: \`ontime_reorder_custom_fields { order }\` — keys in the new display order

Mutations return the updated field list.

An option field's value is one of its option labels, matched exactly, or \`""\` to clear it. Other values are refused.

Keys are case-sensitive. When setting \`custom\` values, reuse an existing field when it covers the concept; otherwise create the missing field — creation is non-destructive and needs no confirmation. Rename and delete are the destructive operations: confirm those with the user.

## Targeting rundowns
Entry read/write tools accept an optional \`rundownId\`.
- Omit \`rundownId\` to target the currently loaded live rundown.
- Pass a rundown ID from \`ontime_list_rundowns\` to edit a background rundown without loading it.
- Loading a rundown with \`ontime_load_rundown\` switches the live rundown and resets runtime state; do not load a rundown just to edit it in the background.

## Playback states (runtime only)
\`'stop' | 'play' | 'pause' | 'armed' | 'roll'\`
While playback is not \`stop\`, changes to the loaded rundown show on screens at once. Ontime refuses the ones which would change what is on air, with the code \`show_running\`:
- editing the live event, the next event, or their group
- changing the schedule up to the next event, or adding, deleting, moving, copying, swapping or grouping entries there
- renaming or renumbering cues, anywhere in the loaded rundown
- loading a rundown or project, changing the project info, custom field names or options, or what the screens look like (CSS, URL presets, custom views)

Tell the user what the change does on air. Only if they agree, call again with \`force: true\`. Other changes after the next event go through, and can move when the group and the show are expected to end. So does any edit to a background rundown using \`rundownId\`.

A connection with read access only lists the tools which change nothing.

## Available resources
- \`ontime://schema\` — this document
- \`ontime://style-guide\` — rundown design best practices: grouping, colour palette, cue naming, custom field usage. Read before creating or restyling a rundown.
- \`ontime://guide/timing\` — planned, delayed and expected times, offset, delays, count to end and units. Read for questions about running late or landing on time.
- \`ontime://views\` — Ontime's role-specific views, URL parameters, URL presets, and custom views. Read when recommending how a team member should follow or edit the show.
- \`ontime://rundown/current\` — the currently loaded rundown (JSON)
- \`ontime://rundowns\` — all rundowns in the project (JSON)
- \`ontime://project/info\` — project metadata (JSON)
- \`ontime://project/custom-fields\` — custom field definitions (JSON)
- \`ontime://docs\` — index of Ontime documentation topics with URLs

## Further reading
Full Ontime documentation: **https://docs.getontime.no**
`;

// ---- Documentation index ----
// Served at ontime://docs. Agents read this when they need to point users to official docs.

export const ONTIME_DOCS_MARKDOWN = `# Ontime Documentation Index

Main site: https://docs.getontime.no

## Getting started
- Installation & setup: https://docs.getontime.no/installation/

## Core concepts
- Rundown: https://docs.getontime.no/concepts/rundown/
- Timer types (count-down, count-up, clock, none): https://docs.getontime.no/concepts/timer/
- Time entry format: https://docs.getontime.no/concepts/time-entry/
- Event actions (end action, link start): https://docs.getontime.no/concepts/event-actions/
- Delays and blocks: https://docs.getontime.no/concepts/delays-and-blocks/

## Features
- Custom fields: https://docs.getontime.no/features/custom-fields/
- Automations (triggers, filters, outputs): https://docs.getontime.no/features/automations/
- URL presets / shared views: https://docs.getontime.no/features/url-presets/
- HTTP Integration: https://docs.getontime.no/api/http/
- OSC Integration: https://docs.getontime.no/api/osc/
- Make custom views: https://docs.getontime.no/features/custom-views/

## Views
- Configuring views: https://docs.getontime.no/quick-tips/configuring-views/
- Operator view: https://docs.getontime.no/interface/production/operator/
- Cuesheet: https://docs.getontime.no/interface/production/cuesheet/
- Render views in third-party apps: https://docs.getontime.no/quick-tips/render-elsewhere/

## Quick tips
- Managing delays: https://docs.getontime.no/quick-tips/managing-delays/
- Smart time entry: https://docs.getontime.no/quick-tips/smart-time-entry/

## Helpful references
- Ontime Cloud: https://docs.getontime.no/ontime-cloud/
- Connect to companion module: https://docs.getontime.no/additional-notes/companion-module/
- Import data from spreadsheets: https://docs.getontime.no/features/import-spreadsheet/
`;
