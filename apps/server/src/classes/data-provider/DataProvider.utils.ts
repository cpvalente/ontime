import { DatabaseModel } from 'ontime-types';

import { mergeCustomFieldList } from '../../api-data/custom-fields/customFields.utils.js';
import { toStoredRundown } from '../../api-data/rundown/rundown.utils.js';
import { normaliseUrlPresets } from '../../api-data/url-presets/urlPresets.utils.js';

/**
 * Writes a project as its file stores it: rundowns keep only the user input
 */
export function stringifyProjectFile(data: DatabaseModel): string {
  return JSON.stringify(toStoredProject(data), null, 2);
}

/**
 * A project in the shape its file stores it
 */
export function toStoredProject<T extends Pick<DatabaseModel, 'rundowns'>>(data: T) {
  const rundowns = Object.fromEntries(
    Object.entries(data.rundowns).map(([id, rundown]) => [id, toStoredRundown(rundown)]),
  );
  return { ...data, rundowns };
}

/**
 * Merges a partial ontime project into a given ontime project
 */
export function safeMerge(existing: DatabaseModel, newData: Partial<DatabaseModel>): DatabaseModel {
  // rundowns are merged separately below by reference (only the top-level map is copied,
  // same as the other properties here) - deep-cloning them here would be wasted work,
  // since a project's rundowns are by far the largest part of this object
  const { rundowns: existingRundowns, ...existingRest } = existing;
  const { rundowns: newRundowns = {}, ...newDataRest } = newData;

  const deepExisting = structuredClone(existingRest);
  const deepNewData = structuredClone(newDataRest);

  // destructure each property to simplify merging not provided ie: ...{} has no effect
  const {
    project = {},
    settings = {},
    viewSettings = {},
    urlPresets = [],
    customFields = [],
    automation,
    teleprompter = {},
  } = deepNewData;

  return {
    // a patch never changes which project this is, or its revision
    projectId: existing.projectId,
    revision: existing.revision,
    rundowns: { ...existingRundowns, ...newRundowns },
    project: { ...deepExisting.project, ...project },
    settings: { ...deepExisting.settings, ...settings },
    viewSettings: { ...deepExisting.viewSettings, ...viewSettings },
    urlPresets: normaliseUrlPresets([...deepExisting.urlPresets, ...urlPresets]),
    // custom fields can be merged
    customFields: mergeCustomFieldList(deepExisting.customFields, customFields),
    // trigger and automation are coupled and cannot be changed individually so we replace the whole automation
    automation: automation ?? deepExisting.automation,
    teleprompter: { ...deepExisting.teleprompter, ...teleprompter },
  };
}
