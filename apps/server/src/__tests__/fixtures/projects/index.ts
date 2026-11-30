import type { DatabaseModel } from 'ontime-types';

import { allEntryTypes } from './allEntryTypes.js';
import { multiday } from './multiday.js';
import { needsRepair } from './needsRepair.js';
import { threeEvents } from './threeEvents.js';

/** the fixture projects with a snapshot, see fixtures/README.md */
export const fixtureProjects = { threeEvents, allEntryTypes, multiday, needsRepair } satisfies Record<
  string,
  DatabaseModel
>;

export type FixtureProjectName = keyof typeof fixtureProjects;
