import { useSessionStorage } from '@mantine/hooks';
import { memo } from 'react';

import * as Editor from '../../common/components/editor-utils/EditorUtils';
import ErrorBoundary from '../../common/components/error-boundary/ErrorBoundary';
import ViewNavigationMenu from '../../common/components/navigation-menu/ViewNavigationMenu';
import ProtectRoute from '../../common/components/protect-route/ProtectRoute';
import {
  useActivateRundownScope,
  useIsActiveRundownScope,
  useRundownScope,
} from '../../common/context/RundownScopeContext';
import { useIsSmallDevice } from '../../common/hooks/useIsSmallDevice';
import { handleLinks } from '../../common/utils/linkUtils';
import { cx } from '../../common/utils/styleUtils';
import { getIsNavigationLocked } from '../../externals';
import { AppMode } from '../../ontimeConfig';
import EntryEditModal from '../../views/cuesheet/cuesheet-edit-modal/EntryEditModal';
import { EditorLayoutMode, useEditorLayout } from '../../views/editor/useEditorLayout';
import RundownEntryEditor from './entry-editor/RundownEntryEditor';
import FinderPlacement from './placements/FinderPlacement';
import RenumberCuesDialog from './renumber-cues-dialog/RenumberCuesDialog';
import { RundownContextMenu } from './rundown-context-menu/RundownContextMenu';
import RundownHeader from './rundown-header/RundownHeader';
import RundownHeaderMobile from './rundown-header/RundownHeaderMobile';
import RundownTable from './rundown-table/RundownTable';
import { RundownViewMode } from './rundown.options';
import RundownList from './RundownList';
import { EditInModalContext } from './split/EditInModalContext';
import { useEditorFollowMode } from './useEditorFollowMode';

import style from './RundownExport.module.scss';

export default memo(RundownExport);

interface RundownExportProps {
  /** shown beside another rundown */
  isSplit?: boolean;
}

function RundownExport({ isSplit }: RundownExportProps) {
  const isExtracted = window.location.pathname.includes('/rundown');
  const { editorMode } = useEditorFollowMode();
  const { layoutMode } = useEditorLayout();
  const { followsLoaded } = useRundownScope();
  // a rundown chosen beside the loaded one keeps its own view mode
  const [viewMode, setViewMode] = useSessionStorage<RundownViewMode>({
    key: followsLoaded ? 'rundown-view-mode' : 'rundown-view-mode-split',
    defaultValue: RundownViewMode.List,
  });
  const isSmallDevice = useIsSmallDevice();
  // the rundown the user clicks or tabs into takes the keyboard
  const activateScope = useActivateRundownScope();
  const activateProps = { onPointerDownCapture: activateScope, onFocusCapture: activateScope };
  const isActiveScope = useIsActiveRundownScope();

  if (isSmallDevice && isExtracted) {
    return (
      <ProtectRoute permission='editor'>
        <div
          className={cx([style.rundownExport, style.extracted])}
          data-target='small-device'
          data-testid='panel-rundown'
          {...activateProps}
        >
          <FinderPlacement />
          <ViewNavigationMenu suppressSettings />
          <div className={style.rundown}>
            <ErrorBoundary>
              <RundownRoot isSmallDevice isExtracted viewMode={viewMode} setViewMode={setViewMode} />
              <RundownContextMenu />
            </ErrorBoundary>
          </div>
        </div>
      </ProtectRoute>
    );
  }

  // a split has no room for the side editor, rows edit in the entry edit modal instead
  const hideSideBar =
    isSplit ||
    layoutMode === EditorLayoutMode.TRACKING ||
    (isExtracted && editorMode === AppMode.Run) ||
    viewMode === RundownViewMode.Table;

  return (
    <ProtectRoute permission='editor'>
      <div
        className={cx([style.rundownExport, isExtracted && style.extracted])}
        data-testid='panel-rundown'
        data-keyboard={isSplit && isActiveScope ? 'active' : undefined}
        {...activateProps}
      >
        <FinderPlacement />
        {isExtracted && <ViewNavigationMenu suppressSettings isNavigationLocked={getIsNavigationLocked()} />}
        <div className={style.rundown}>
          <Editor.Panel className={style.list}>
            <ErrorBoundary>
              {/* the extracted rundown follows the loaded one */}
              {!isExtracted && followsLoaded && (
                <Editor.CornerExtract onClick={(event) => handleLinks('rundown', event)} />
              )}
              <EditInModalContext.Provider value={Boolean(isSplit)}>
                <RundownRoot
                  isExtracted={isExtracted}
                  isSplit={isSplit}
                  viewMode={viewMode}
                  setViewMode={setViewMode}
                />
              </EditInModalContext.Provider>
              <RundownContextMenu />
            </ErrorBoundary>
          </Editor.Panel>
          {!hideSideBar && (
            <div className={style.side}>
              <ErrorBoundary>
                <RundownEntryEditor />
              </ErrorBoundary>
            </div>
          )}
        </div>
      </div>
    </ProtectRoute>
  );
}

interface RundownRootProps {
  isSmallDevice?: boolean;
  isExtracted?: boolean;
  isSplit?: boolean;
  viewMode: RundownViewMode;
  setViewMode: (mode: RundownViewMode) => void;
}

function RundownRoot({ isSmallDevice, isExtracted, isSplit, viewMode, setViewMode }: RundownRootProps) {
  return (
    <div className={style.rundownRoot}>
      {isSmallDevice ? (
        <RundownHeaderMobile viewMode={viewMode} setViewMode={setViewMode} />
      ) : (
        <RundownHeader isExtracted={isExtracted} isSplit={isSplit} viewMode={viewMode} setViewMode={setViewMode} />
      )}
      {viewMode === RundownViewMode.List ? <RundownList /> : <RundownTable />}
      {(viewMode === RundownViewMode.Table || isSplit) && <EntryEditModal />}
      <RenumberCuesDialog />
    </div>
  );
}
