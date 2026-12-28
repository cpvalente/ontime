import type { CustomFields, TimeFormat } from 'ontime-types';

import type { AppMode } from '../../../ontimeConfig';
import { makeCuesheetColumns } from '../../../views/cuesheet/cuesheet-table/cuesheet-table-elements/cuesheetColsFactory';
import type { CuesheetColumnDef } from '../../../views/cuesheet/cuesheet-table/cuesheetTable.features';

/** Reuses the columns of the cuesheet, with full access in Edit and read only in Run */
export function makeRundownColumns(
  customFields: CustomFields,
  mode: AppMode,
  timeFormat: TimeFormat,
): CuesheetColumnDef[] {
  return makeCuesheetColumns(customFields, mode, undefined, timeFormat);
}
