import type { DatabaseModel, OntimeEntry, OntimeEvent, OntimeGroup, Rundown } from 'ontime-types';
import { MILLIS_PER_HOUR, MILLIS_PER_MINUTE, createEvent } from 'ontime-utils';

import { makeNewProject } from '../../../models/dataModel.js';

/** all fixture projects share one id, as copies of the same show would */
export const fixtureProjectId = 'f1f1f1f1-0000-4000-8000-000000000001';

/** a group with the entries nested in it, in order */
type FixtureGroup = { group: OntimeGroup; entries: OntimeEntry[] };

/** time of day as written in a rundown, 'hh:mm' */
export function timeOfDay(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * MILLIS_PER_HOUR + minutes * MILLIS_PER_MINUTE;
}

/** an event with a planned start and a duration in minutes */
export function makeFixtureEvent(
  id: string,
  title: string,
  start: string,
  minutes: number,
  patch: Partial<OntimeEvent> = {},
): OntimeEvent {
  const event = createEvent({
    id,
    title,
    timeStart: timeOfDay(start),
    duration: minutes * MILLIS_PER_MINUTE,
    ...patch,
  });
  if (!event) throw new Error(`Fixture event ${id} is not valid`);
  return event;
}

/**
 * Builds a rundown from its entries in show order
 * The order lists only top level entries, entries nested in a group are listed by the group
 */
export function makeFixtureRundown(id: string, title: string, items: (OntimeEntry | FixtureGroup)[]): Rundown {
  const rundown: Rundown = { id, title, order: [], flatOrder: [], entries: {}, revision: 0 };
  for (const item of items) {
    if ('group' in item) {
      const { group, entries } = item;
      group.entries = entries.map((entry) => entry.id);
      rundown.order.push(group.id);
      rundown.flatOrder.push(group.id);
      rundown.entries[group.id] = group;
      for (const entry of entries) {
        (entry as Exclude<OntimeEntry, OntimeGroup>).parent = group.id;
        rundown.flatOrder.push(entry.id);
        rundown.entries[entry.id] = entry;
      }
    } else {
      rundown.order.push(item.id);
      rundown.flatOrder.push(item.id);
      rundown.entries[item.id] = item;
    }
  }
  return rundown;
}

/** a project at the current version, the first rundown is the one loaded */
export function makeFixtureProject(
  title: string,
  rundowns: Rundown[],
  patch: Partial<DatabaseModel> = {},
): DatabaseModel {
  const project = makeNewProject();
  return {
    ...project,
    projectId: fixtureProjectId,
    project: { ...project.project, title },
    rundowns: Object.fromEntries(rundowns.map((rundown) => [rundown.id, rundown])),
    ...patch,
  };
}
