import { MaybeString, ProjectRundown } from 'ontime-types';
import { ReactNode, Ref } from 'react';

import { useRundownScope } from '../../../common/context/RundownScopeContext';
import ModeSwitch from '../../../features/overview/composite/ModeSwitch';
import OverviewHeader from '../../../features/overview/OverviewHeader';
import { AppMode } from '../../../ontimeConfig';
import CuesheetShareModal from '../cuesheet-table/cuesheet-table-settings/CuesheetShareModal';
import { useCuesheetPermissions } from '../useTablePermissions';
import CuesheetStatus from './CuesheetStatus';
import RundownPicker from './RundownPicker';

import style from './CuesheetOverview.module.scss';

interface CuesheetOverviewProps {
  navElements: ReactNode;
  cuesheetMode: AppMode;
  setCuesheetMode: (mode: AppMode) => void;
  selectedRundownId: MaybeString;
  loadedRundownId: string;
  setSelectedRundownId: (rundownId: string) => void;
  projectRundowns: ProjectRundown[];
  /** the table shows its options here */
  optionsRef: Ref<HTMLDivElement>;
}

/** What is open and how to work on it, over what is running */
export default function CuesheetOverview({
  navElements,
  cuesheetMode,
  setCuesheetMode,
  selectedRundownId,
  loadedRundownId,
  setSelectedRundownId,
  projectRundowns,
  optionsRef,
}: CuesheetOverviewProps) {
  'use memo';
  const { rundownId, isLoaded } = useRundownScope();
  const canChangeMode = useCuesheetPermissions((state) => state.canChangeMode);
  const canShare = useCuesheetPermissions((state) => state.canShare);

  // until we know which rundown is loaded, none is called a background one
  const isBackground = loadedRundownId !== '' && !isLoaded;
  const rundownTitle = projectRundowns.find(({ id }) => id === rundownId)?.title.trim() ?? '';

  return (
    <header className={style.header}>
      <OverviewHeader
        hideClockOnPhones
        className={style.top}
        navElements={navElements}
        rundownTitle={
          <div className={style.rundown}>
            {canChangeMode ? (
              <RundownPicker
                title={rundownTitle}
                selectedRundownId={selectedRundownId}
                loadedRundownId={loadedRundownId}
                setSelectedRundownId={setSelectedRundownId}
                projectRundowns={projectRundowns}
                disabled={cuesheetMode === AppMode.Run}
              />
            ) : (
              <span className={style.title} title={rundownTitle}>
                {rundownTitle}
              </span>
            )}
            {isBackground && <span className={style.tag}>Not loaded</span>}
          </div>
        }
        modeSwitch={
          canChangeMode && (
            <ModeSwitch
              mode={cuesheetMode}
              setMode={setCuesheetMode}
              runTitle={isBackground ? 'Only the loaded rundown can run' : 'Follow the show, nothing can be edited'}
              isRunDisabled={!isLoaded}
            />
          )
        }
      >
        <div className={style.tools}>
          <div ref={optionsRef} />
          {canShare && (
            <div className={style.share}>
              <CuesheetShareModal />
            </div>
          )}
        </div>
      </OverviewHeader>
      <CuesheetStatus isBackground={isBackground} />
    </header>
  );
}
