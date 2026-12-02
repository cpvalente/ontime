import type { DatabaseModel, EntryId, Rundown } from 'ontime-types';
import { MILLIS_PER_HOUR, MILLIS_PER_MINUTE } from 'ontime-utils';

import type { FixtureProjectName } from '../projects/index.js';

/** two servers that were linked, then edited separately, each side starting from the base project */
export type Split = {
  title: string;
  base: FixtureProjectName;
  a: Edit[];
  b: Edit[];
  expectedHeal: ExpectedHeal;
};

export type Side = 'a' | 'b';

/** a request to the side's server, `at` is the time since the split in ms */
export type Edit = { at: number; method: 'POST' | 'PUT' | 'PATCH' | 'DELETE'; path: string; body?: unknown };

export type SectionName = Exclude<keyof DatabaseModel, 'rundowns' | 'projectId' | 'revision'>;

/** what heal keeps or replaces whole: an entry, the layout of a rundown or a project section */
export type Unit = { entry: EntryId } | { layout: Rundown['id'] } | { section: SectionName };

/** a unit changed on both sides, the higher (at, nodeId) of its last edits is kept */
export type Conflict = Unit & { kept: Side; by: 'newer' | 'nodeId' };

/**
 * Units changed on one side only are taken as they are
 * What is lost is the losing side's version of each conflict
 */
export type ExpectedHeal = {
  conflicts: Conflict[];
  /** the entries of these groups after heal, given where placing an entry is the case under test */
  groups?: Record<EntryId, EntryId[]>;
};

/** the node ids heal compares on a tie, b is the higher one */
export const nodeIds: Record<Side, string> = { a: 'node-a', b: 'node-b' };

export const minutes = (n: number) => n * MILLIS_PER_MINUTE;
export const hours = (n: number) => n * MILLIS_PER_HOUR;
