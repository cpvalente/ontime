import { bothReorder } from './bothReorder.js';
import { deleteThenEdit } from './deleteThenEdit.js';
import { editThenDelete } from './editThenDelete.js';
import { longPrepSmallFix } from './longPrepSmallFix.js';
import { oneSideEdits } from './oneSideEdits.js';
import { sameEntryDifferentFields } from './sameEntryDifferentFields.js';
import { sameEntrySameTime } from './sameEntrySameTime.js';
import { settingsAndFieldRename } from './settingsAndFieldRename.js';
import type { Split } from './split.js';
import { spreadsheetImport } from './spreadsheetImport.js';

export const splits = {
  oneSideEdits,
  sameEntryDifferentFields,
  sameEntrySameTime,
  bothReorder,
  deleteThenEdit,
  editThenDelete,
  longPrepSmallFix,
  spreadsheetImport,
  settingsAndFieldRename,
} satisfies Record<string, Split>;
