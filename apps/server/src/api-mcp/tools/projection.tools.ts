import { deepEqual } from 'fast-equals';
import { type EntryId, type PlayableEvent, type Rundown, isOntimeEvent } from 'ontime-types';
import { z } from 'zod';

import { getCurrentRundown, getRundownMetadata, previewEdits } from '../../api-data/rundown/rundown.dao.js';
import type { RundownMetadata } from '../../api-data/rundown/rundown.types.js';
import { InvalidInputError, NotFoundError } from '../../middleware/errors.js';
import { type ScheduleProjection, projectSchedule } from '../../services/runtime-service/projection.utils.js';
import { getOffsetWithEvent, getState } from '../../stores/runtimeState.js';
import { timeOfDaySchema } from '../mcp.schema.js';
import { CHARACTER_LIMIT, READ, defineTool, takeWithin } from '../mcp.toolkit.js';

const editSchema = z.strictObject({
  id: z.string().describe('Event id'),
  skip: z.boolean().optional().describe('true drops the event, false brings back a skipped one'),
  duration: z.number().min(0).optional().describe('Duration in ms'),
  timeStart: timeOfDaySchema
    .optional()
    .describe('Start in ms from midnight. Refused for a linked event, which starts when the one before ends'),
  timeEnd: timeOfDaySchema.optional().describe('End in ms from midnight'),
});
type HypotheticalEdit = z.output<typeof editSchema>;

export const projectionTools = [
  defineTool({
    name: 'ontime_get_schedule_projection',
    description:
      'Project when the rest of the loaded show plays: will it end on time, which events are late, and what would happen if events were cut or changed. Changes nothing. ' +
      'Returns { playback, clock (time of day), liveId, currentDay, current }, and whatIf when asked for. Each of the two holds showEnd { planned, expected }, groups [{ id, title, plannedEnd, expectedEnd }] and events: the live one and the playable ones after it, or all when nothing is loaded. ' +
      'Each event has planned, delayed (plan with the announced delays) and expected start and end. A count to end event also has deadlineSlack: the time left for it between the expected end of the event before and its deadline, negative if missed. ' +
      'Times are ms from midnight of rundown day currentDay: 86400000 and above is the next day, below 0 the day before. Subtract planned from expected to get how late something is. The expected start of the live event is when it started. An armed event past its start counts as starting now. With playback "stop" expected is only the plan and says nothing about being late: say so. ' +
      '`whatIf` lists only the events whose times change, and noLongerPlayed, the ids which drop out. An edit also moves the plan, so compare expected in `whatIf` with planned in `current`. ' +
      'Long lists are cut, with eventsOmitted or groupsOmitted counting the rest: use `ids` to ask for the events you need.',
    annotations: READ,
    input: {
      ids: z
        .array(z.string())
        .optional()
        .describe('Only list these events. The show end and the groups still to end are always given.'),
      whatIf: z
        .array(editSchema)
        .min(1)
        .optional()
        .describe(
          'Edits to try, applied together as if saved with ontime_update_entry, and never saved. Linked events follow. The live event can change its times, but cannot be skipped.',
        ),
    },
    run: ({ ids, whatIf }) => {
      const { clock, eventNow, timer, rundown: runtime } = getState();
      const liveId = eventNow?.id ?? null;
      const currentDay = runtime.currentDay ?? 0;

      const project = (rundown: Readonly<Rundown>, metadata: Readonly<RundownMetadata>) => {
        // an edit can move the live event to another rundown day, today is then that day
        const { currentDay: today, ...offset } =
          liveId === null
            ? { absolute: 0, relative: 0, startedLate: 0, currentDay }
            : getOffsetWithEvent(rundown.entries[liveId] as PlayableEvent);
        return projectSchedule(rundown, metadata, {
          loadedId: liveId,
          playback: timer.playback,
          offset,
          currentDay: today,
        });
      };
      // both projections share the response, which other tools keep to 25 000 characters
      const share = (CHARACTER_LIMIT - 1000) / (whatIf ? 2 : 1);
      const toResponse = ({ showEnd, groups }: ScheduleProjection, events: ScheduleProjection['events']) => {
        const listed = ids ? events.filter(({ id }) => ids.includes(id)) : events;
        const shownEvents = takeWithin(listed, share * 0.7);
        const shownGroups = takeWithin(groups, share * 0.25);
        return {
          showEnd,
          groups: shownGroups,
          groupsOmitted: groups.length - shownGroups.length || undefined,
          events: shownEvents,
          eventsOmitted: listed.length - shownEvents.length || undefined,
        };
      };

      const loaded = getCurrentRundown();
      const current = project(loaded, getRundownMetadata());
      const response = {
        playback: timer.playback,
        clock,
        liveId,
        currentDay,
        current: toResponse(current, current.events),
      };
      if (!whatIf) return response;

      assertCanPreview(loaded, whatIf, liveId);
      const preview = previewEdits(whatIf);
      const changed = project(preview.rundown, preview.metadata);
      const before = new Map(current.events.map((event) => [event.id, event]));
      const played = new Set(changed.events.map(({ id }) => id));
      return {
        ...response,
        whatIf: {
          ...toResponse(
            changed,
            changed.events.filter((event) => !deepEqual(event, before.get(event.id))),
          ),
          noLongerPlayed: [...before.keys()].filter((id) => !played.has(id)),
        },
      };
    },
  }),
];

/** @throws if an edit would do nothing, or would stop the show, so its projection would mislead */
function assertCanPreview({ entries }: Readonly<Rundown>, edits: HypotheticalEdit[], liveId: EntryId | null) {
  for (const { id, skip, timeStart } of edits) {
    const entry = entries[id];
    if (!entry) throw new NotFoundError(`No entry with id ${id}`);
    if (!isOntimeEvent(entry)) {
      throw new InvalidInputError(`Entry ${id} is a ${entry.type}, whatIf only takes events.`);
    }
    if (skip === true && id === liveId) {
      throw new InvalidInputError(
        `Event ${id} is live, skipping it stops playback. Try a shorter duration, or skip events after it.`,
      );
    }
    if (timeStart !== undefined && entry.linkStart) {
      throw new InvalidInputError(
        `Event ${id} is linked, so it starts when the event before it ends. Change the event before it instead.`,
      );
    }
  }
}
