import type { ListResourcesResult, ReadResourceResult } from '@modelcontextprotocol/server';

import { readCssFile } from '../api-data/assets/assets.service.js';
import { customViewMaxFileSize } from '../api-data/custom-views/customViews.service.js';
import { getProjectData } from '../api-data/project-data/projectData.dao.js';
import { getCurrentRundown, getProjectCustomFields } from '../api-data/rundown/rundown.dao.js';
import { normalisedToRundownArray } from '../api-data/rundown/rundown.utils.js';
import { getSessionStats } from '../api-data/session/session.service.js';
import { getViewSettings } from '../api-data/view-settings/viewSettings.dao.js';
import { getDataProvider } from '../classes/data-provider/DataProvider.js';
import { isOntimeCloud } from '../setup/environment.js';
import {
  ONTIME_STYLE_GUIDE_MARKDOWN,
  ONTIME_TIMING_MARKDOWN,
  ONTIME_VIEWS_MARKDOWN,
  ONTIME_VIEW_DATA_MARKDOWN,
  makeCustomViewTemplateMarkdown,
  makeViewsCustomiseMarkdown,
} from './mcp.guides.js';
import { ONTIME_DOCS_MARKDOWN, ONTIME_SCHEMA_MARKDOWN } from './mcp.schema.js';

export const RESOURCE_DEFINITIONS: ListResourcesResult['resources'] = [
  {
    uri: 'ontime://schema',
    name: 'ontime-schema',
    title: 'Ontime data model reference',
    description:
      'Markdown reference for rundown structure, event fields, time format, and entry types. Read once per session to ground tool calls in the correct data model.',
    mimeType: 'text/markdown',
  },
  {
    uri: 'ontime://server',
    name: 'ontime-server',
    title: 'This server and project',
    description:
      'Read to know which server and project this is before answering about them: { version, projectId, projectName, isCloud, playback, oscInput: { enabled, port }, automationsEnabled }.',
    mimeType: 'application/json',
  },
  {
    uri: 'ontime://rundown/current',
    name: 'current-rundown',
    title: 'Currently loaded rundown',
    description:
      'The rundown currently active in Ontime, with its full entries map and order. Re-read after any mutating call to see updated state.',
    mimeType: 'application/json',
  },
  {
    uri: 'ontime://rundowns',
    name: 'project-rundowns',
    title: 'All rundowns in the project',
    description: 'List of every rundown stored in the current project, plus the ID of the one currently loaded.',
    mimeType: 'application/json',
  },
  {
    uri: 'ontime://project/info',
    name: 'project-info',
    title: 'Project metadata',
    description: 'Project title, description, URL, info, logo, and custom header fields.',
    mimeType: 'application/json',
  },
  {
    uri: 'ontime://project/custom-fields',
    name: 'project-custom-fields',
    title: 'Custom field definitions',
    description:
      'Custom field definitions in display order: [{ key, label, type, colour }]. Entries reference these keys in their `custom` object.',
    mimeType: 'application/json',
  },
  {
    uri: 'ontime://style-guide',
    name: 'ontime-style-guide',
    title: 'Rundown style guide',
    description:
      'Best practices for tidy, easy-to-read rundowns: grouping, colour conventions and the default Ontime palette, cue naming, custom fields vs notes, timing hygiene. Read before creating or restyling a rundown.',
    mimeType: 'text/markdown',
  },
  {
    uri: 'ontime://guide/timing',
    name: 'ontime-timing-guide',
    title: 'Timing guide',
    description:
      'Planned, delayed and expected times, what the offset means, delays, count to end, flags, group targets and units. Read before answering questions about running late or landing on time.',
    mimeType: 'text/markdown',
  },
  {
    uri: 'ontime://views',
    name: 'ontime-views',
    title: 'Views and sharing guide',
    description:
      'What each Ontime view (timer, backstage, operator, cuesheet, timeline, countdown, studio clock, project info) is for, key URL parameters, URL presets, and custom views. Read when recommending how a team member should follow or edit the show.',
    mimeType: 'text/markdown',
  },
  {
    uri: 'ontime://views/customise',
    name: 'ontime-views-customise',
    title: 'View customisation guide',
    description:
      'How to change the look of the screens: per-screen URL options, CSS for a view or every screen, or a custom view. Includes the example CSS and the current CSS override and whether it is on. Read before styling views.',
    mimeType: 'text/markdown',
  },
  {
    uri: 'ontime://views/custom-view-template',
    name: 'ontime-custom-view-template',
    title: 'Custom view template',
    description:
      'A starting index.html for a custom view that reads live data from Ontime, with the upload rules. Read before writing a custom view.',
    mimeType: 'text/markdown',
  },
  {
    uri: 'ontime://views/data',
    name: 'ontime-view-data',
    title: 'Live data for a custom view',
    description:
      'What a custom view receives from Ontime: how to connect, the messages, every field with its unit, how to count timers, and the commands it may send. Read before writing or changing a custom view.',
    mimeType: 'text/markdown',
  },
  {
    uri: 'ontime://docs',
    name: 'ontime-docs',
    title: 'Ontime documentation index',
    description:
      'Curated index of Ontime documentation topics with direct links to https://docs.getontime.no. Read this when you need to understand a concept in more depth or want to point the user to official documentation.',
    mimeType: 'text/markdown',
  },
];

const RESOURCE_READERS: Record<string, { mimeType: string; read: () => string | Promise<string> }> = {
  'ontime://schema': { mimeType: 'text/markdown', read: () => ONTIME_SCHEMA_MARKDOWN },
  'ontime://style-guide': { mimeType: 'text/markdown', read: () => ONTIME_STYLE_GUIDE_MARKDOWN },
  'ontime://guide/timing': { mimeType: 'text/markdown', read: () => ONTIME_TIMING_MARKDOWN },
  'ontime://views': { mimeType: 'text/markdown', read: () => ONTIME_VIEWS_MARKDOWN },
  'ontime://views/customise': {
    mimeType: 'text/markdown',
    read: async () => {
      // the guidance stays useful without the user's CSS, so a read failure does not fail the resource
      const userCss = await readCssFile().catch(() => '/* the current CSS override could not be read */');
      return makeViewsCustomiseMarkdown(userCss, getViewSettings().overrideStyles);
    },
  },
  'ontime://views/custom-view-template': {
    mimeType: 'text/markdown',
    read: () => makeCustomViewTemplateMarkdown(customViewMaxFileSize / 1_000_000),
  },
  'ontime://views/data': { mimeType: 'text/markdown', read: () => ONTIME_VIEW_DATA_MARKDOWN },
  'ontime://docs': { mimeType: 'text/markdown', read: () => ONTIME_DOCS_MARKDOWN },
  'ontime://server': { mimeType: 'application/json', read: readServer },
  'ontime://rundown/current': {
    mimeType: 'application/json',
    read: () => JSON.stringify(getCurrentRundown()),
  },
  'ontime://rundowns': {
    mimeType: 'application/json',
    read: () => {
      const rundowns = normalisedToRundownArray(getDataProvider().getProjectRundowns());
      const loaded = getCurrentRundown().id;
      return JSON.stringify({ loaded, rundowns });
    },
  },
  'ontime://project/info': {
    mimeType: 'application/json',
    read: () => JSON.stringify(getProjectData()),
  },
  'ontime://project/custom-fields': {
    mimeType: 'application/json',
    read: () => JSON.stringify(getProjectCustomFields()),
  },
};

/** Fields are picked one by one, a read only connection must not be handed anything secret */
async function readServer(): Promise<string> {
  const { version, projectId, projectName, playback } = await getSessionStats();
  const { enabledOscIn, oscPortIn, enabledAutomations } = getDataProvider().getAutomation();

  return JSON.stringify({
    version,
    projectId,
    projectName,
    isCloud: isOntimeCloud,
    playback,
    // the cloud never binds the OSC socket, whatever the project says
    oscInput: { enabled: enabledOscIn && !isOntimeCloud, port: oscPortIn },
    automationsEnabled: enabledAutomations,
  });
}

export async function handleReadResource(uri: string): Promise<ReadResourceResult> {
  const reader = RESOURCE_READERS[uri];
  if (!reader) throw new Error(`Unknown resource URI: ${uri}`);
  return { contents: [{ uri, mimeType: reader.mimeType, text: await reader.read() }] };
}
