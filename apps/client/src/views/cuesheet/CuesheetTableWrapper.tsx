import { memo, use, useMemo } from 'react';

import { PresetContext } from '../../common/context/PresetContext';
import useCustomFields from '../../common/hooks-query/useCustomFields';
import useSettings from '../../common/hooks-query/useSettings';
import { AppMode } from '../../ontimeConfig';
import CuesheetDnd from './cuesheet-dnd/CuesheetDnd';
import { makeCuesheetColumns } from './cuesheet-table/cuesheet-table-elements/cuesheetColsFactory';
import CuesheetTable from './cuesheet-table/CuesheetTable';

interface CuesheetTableWrapperProps {
  cuesheetMode: AppMode;
  /** element in the header which holds the options of the table */
  optionsSlot: HTMLElement | null;
}

export default memo(CuesheetTableWrapper);
function CuesheetTableWrapper({ cuesheetMode, optionsSlot }: CuesheetTableWrapperProps) {
  const preset = use(PresetContext);
  const { data: customFields } = useCustomFields();
  const { timeFormat } = useSettings().data;

  const columns = useMemo(
    () => makeCuesheetColumns(customFields, cuesheetMode, preset, timeFormat),
    [customFields, cuesheetMode, preset, timeFormat],
  );

  return (
    <CuesheetDnd columns={columns}>
      <CuesheetTable columns={columns} cuesheetMode={cuesheetMode} tableRoot='cuesheet' optionsSlot={optionsSlot} />
    </CuesheetDnd>
  );
}
