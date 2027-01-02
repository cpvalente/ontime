import { memo, useEffect, useMemo } from 'react';

import useCustomFields from '../../../common/hooks-query/useCustomFields';
import useSettings from '../../../common/hooks-query/useSettings';
import CuesheetDnd from '../../../views/cuesheet/cuesheet-dnd/CuesheetDnd';
import CuesheetTable from '../../../views/cuesheet/cuesheet-table/CuesheetTable';
import { useCuesheetPermissions } from '../../../views/cuesheet/useTablePermissions';
import { useEditorFollowMode } from '../useEditorFollowMode';
import { makeRundownColumns } from './makeRundownColumns';

export default memo(RundownTable);
function RundownTable() {
  const { data: customFields } = useCustomFields();
  const { timeFormat } = useSettings().data;
  const setPermissions = useCuesheetPermissions((state) => state.setPermissions);
  const { editorMode } = useEditorFollowMode();

  // the mode decides what can be edited, the editor has full permissions
  useEffect(() => {
    setPermissions({
      canChangeMode: true,
      canCreateEntries: true,
      canEditEntries: true,
      canFlag: true,
      canShare: true,
    });
  }, [setPermissions]);

  const columns = useMemo(
    () => makeRundownColumns(customFields, editorMode, timeFormat),
    [customFields, editorMode, timeFormat],
  );

  return (
    <CuesheetDnd columns={columns} tableRoot='editor'>
      <CuesheetTable columns={columns} cuesheetMode={editorMode} tableRoot='editor' />
    </CuesheetDnd>
  );
}
