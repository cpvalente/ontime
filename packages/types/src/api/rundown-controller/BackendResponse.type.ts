import type { EntryId, OntimeEntry } from '../../definitions/core/OntimeEntry.js';
import type { Rundown } from '../../definitions/core/Rundown.type.js';
import type { MaybeNumber } from '../../utils/utils.type.js';

export type PatchWithId<T extends OntimeEntry = OntimeEntry> = Partial<T> & { id: EntryId };

export type InsertOptions = {
  after?: EntryId | true;
  before?: EntryId | true;
};

/** Entries to copy into a rundown, without an anchor they go to its end */
export type PasteEntries = {
  fromRundownId: string;
  ids: EntryId[];
  after?: EntryId;
  before?: EntryId;
  /** a group to add to the end of */
  into?: EntryId;
};

export type PasteResult = {
  rundown: Rundown;
  /** the pasted entries in order, without the entries nested in a pasted group */
  pastedIds: EntryId[];
};

/** What a move between rundowns changes: the entries are new in one rundown and gone from the other */
export type MoveResult = PasteResult & { source: Rundown };

export type EventPostPayload = Partial<OntimeEntry> & InsertOptions;

export type TransientEventPayload = Partial<OntimeEntry> & InsertOptions;

export type ProjectRundown = {
  id: string;
  title: string;
  numEntries: number;
  revision: number;
};

export type ProjectRundownsList = {
  loaded: string;
  rundowns: ProjectRundown[];
};

export type RundownSummary = {
  duration: number;
  start: MaybeNumber;
  end: MaybeNumber;
};

export type RenumberCues = {
  ids: EntryId[];
  prefix: string;
  start: string;
  increment: string;
};
