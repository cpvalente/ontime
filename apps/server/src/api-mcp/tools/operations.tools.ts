import { z } from 'zod';

import {
  applyDelay,
  cloneEntry,
  renumberEntries,
  resolveCloneAnchor,
  swapEvents,
} from '../../api-data/rundown/rundown.service.js';
import { getStructureEffect, onLoadedRundown } from '../mcp.guard.js';
import { anchorFields, rundownIdField } from '../mcp.schema.js';
import { getRundownById, getTargetMeta, resolveTargetRundownId } from '../mcp.service.js';
import { WRITE, WRITE_DESTRUCTIVE, defineTool } from '../mcp.toolkit.js';

/** The HTTP route takes any decimal, the service needs digits before the point */
const decimalSchema = z.string().regex(/^[-+]?[0-9]+(\.[0-9]+)?$/);

export const operationsTools = [
  defineTool({
    name: 'ontime_apply_delay',
    description:
      'Write a delay entry into the planned times and remove the delay entry. The entries it moves keep the times it announced, so expected times and offset stay as they were. Refused, changing nothing, when no planned start can keep an announced one, eg: an event announced at or before the start of the one above it. Change the delay then: applying the other delays first helps only sometimes. An event which no longer starts at the end of the previous one is unlinked from it. Usually done after the show, or once the new times are the plan. Returns { target, applied, order }, order being the top level entry IDs.',
    annotations: WRITE_DESTRUCTIVE,
    input: { ...rundownIdField, id: z.string().describe('ID of the delay entry') },
    onAir: ({ rundownId, id }) =>
      getStructureEffect(
        rundownId,
        [id],
        'writes a delay into the planned times of the live rundown and removes the delay',
      ),
    run: async ({ id, ...target }) => {
      const rundownId = resolveTargetRundownId(target);
      const { order } = await applyDelay(rundownId, id);
      return { target: getTargetMeta(rundownId), applied: id, order };
    },
  }),
  defineTool({
    name: 'ontime_clone_entry',
    description:
      'Copy an event, milestone, delay or group (with its entries). Without after or before the copy follows its original; give at most one of them, true being the start or end of its group, or of the rundown without one. An event copy keeps the times, link setting and cue of its original: two events then share a cue, so change it if automations or other systems find events by cue. A group copy is titled "(copy)" and, anchored on an entry inside a group, lands beside that group. Returns { target, created, order }: the new entry IDs, for a group the group first and then its entries.',
    annotations: WRITE,
    input: { ...rundownIdField, id: z.string().describe('ID of the entry to copy'), ...anchorFields },
    onAir: ({ rundownId, id, after, before }) => {
      const { entries } = getRundownById(rundownId);
      const anchor = after === undefined && before === undefined ? { after: id } : { after, before };
      const place = entries[id] ? resolveCloneAnchor(getRundownById(rundownId), entries[id], anchor) : anchor;
      // a copy of an event which has played shares its cue, so going back by cue could find the copy
      return getStructureEffect(
        rundownId,
        [id, place],
        'adds a copy of an entry, with the same cue, to the live rundown',
      );
    },
    run: async ({ id, after, before, ...target }) => {
      const rundownId = resolveTargetRundownId(target);
      const existing = new Set(Object.keys(getRundownById(rundownId).entries));
      const { order, entries } = await cloneEntry(rundownId, id, { after, before });
      const created = Object.keys(entries).filter((entryId) => !existing.has(entryId));
      return { target: getTargetMeta(rundownId), created, order };
    },
  }),
  defineTool({
    name: 'ontime_swap_events',
    description:
      'Exchange the contents of two events between their time slots, eg: two speakers. Use it instead of editing both, which would show one of them twice in between. Each slot keeps its entry ID, position, group, start, end, duration and link to the previous event. Everything else moves to the other slot, including the cue. So an ID now holds the other event, and a cue is found in the other slot. Returns { target, swapped, order }.',
    annotations: WRITE,
    input: { ...rundownIdField, ids: z.array(z.string()).length(2).describe('The two event IDs') },
    onAir: ({ rundownId, ids }) =>
      getStructureEffect(
        rundownId,
        ids,
        'moves cues and contents of two events between their slots in the live rundown',
      ),
    run: async ({ ids, ...target }) => {
      const rundownId = resolveTargetRundownId(target);
      const { order } = await swapEvents(rundownId, ids[0], ids[1]);
      return { target: getTargetMeta(rundownId), swapped: ids, order };
    },
  }),
  defineTool({
    name: 'ontime_renumber_entries',
    description:
      'Rewrite the cues of events as prefix + number, counting up in the order the IDs are given. Events only. Cues are how Companion, OSC, HTTP and automations address events, so ask the user before renumbering an existing show. A space is added after a prefix which does not end in "-" or a space. Decimals do not carry: start "1" with increment "0.1" gives 1.0, 1.1 ... 1.9, 1.10. Returns { target, updated, order }.',
    annotations: WRITE_DESTRUCTIVE,
    input: {
      ...rundownIdField,
      ids: z.array(z.string()).min(1).describe('Event IDs, in the order to number them'),
      prefix: z.string().describe('Text before the number, "" for none'),
      start: decimalSchema.describe('First number, eg "1" or "10.5"'),
      increment: decimalSchema.describe('Step between numbers, eg "1" or "0.1"'),
    },
    onAir: ({ rundownId }) =>
      onLoadedRundown(rundownId, 'renames cues, which automations and other systems may use to find events'),
    run: async ({ ids, prefix, start, increment, ...target }) => {
      const rundownId = resolveTargetRundownId(target);
      const { order } = await renumberEntries(rundownId, ids, prefix, start, increment);
      return { target: getTargetMeta(rundownId), updated: ids, order };
    },
  }),
];
