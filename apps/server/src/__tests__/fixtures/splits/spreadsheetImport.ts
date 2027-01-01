import type { OntimeEvent, RundownImportPayload } from 'ontime-types';

import { allEntryTypes } from '../projects/allEntryTypes.js';
import { type Split, minutes } from './split.js';

/** the rundown as read back from a spreadsheet, with a new title and a new cue */
const sheet = structuredClone(allEntryTypes.rundowns.main);
(sheet.entries.keynote as OntimeEvent).title = 'Keynote: the year ahead';
(sheet.entries.panel as OntimeEvent).cue = 'P1';

const merge: RundownImportPayload = {
  mode: 'merge',
  targetRundownId: 'main',
  rundown: sheet,
  customFields: allEntryTypes.customFields,
  providedFields: { event: ['cue', 'title', 'timeStart', 'duration'], custom: [] },
};

export const spreadsheetImport = {
  title: 'a spreadsheet merged into a rundown is an edit to the entries it changes, not a load',
  base: 'allEntryTypes',
  a: [{ at: minutes(30), method: 'POST', path: '/data/rundowns/import', body: merge }],
  b: [{ at: minutes(10), method: 'PUT', path: '/data/rundowns/main/entry', body: { id: 'coffee', note: 'Oat milk' } }],
  expectedHeal: { conflicts: [] },
} satisfies Split;
