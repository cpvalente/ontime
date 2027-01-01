import { MaybeString, ProjectRundown } from 'ontime-types';
import { ReactNode, Ref } from 'react';
import { IoPencil } from 'react-icons/io5';

import Button from '../../../common/components/buttons/Button';
import { useRundownScope } from '../../../common/context/RundownScopeContext';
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

  const isEditing = cuesheetMode === AppMode.Edit;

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
              />
            ) : (
              <span className={style.title} title={rundownTitle}>
                {rundownTitle}
              </span>
            )}
            {isBackground && <span className={style.tag}>Not loaded</span>}
          </div>
        }
      >
        <div className={style.tools}>
          {canChangeMode && (
            <Button
              variant={isEditing ? 'primary' : 'ghosted-white'}
              className={style.edit}
              title={isEditing ? 'Stop editing' : 'Edit the rundown'}
              onClick={() => setCuesheetMode(isEditing ? AppMode.Run : AppMode.Edit)}
            >
              <IoPencil />
              {isEditing ? 'Editing' : 'Edit'}
            </Button>
          )}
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
