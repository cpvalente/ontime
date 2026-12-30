import { useDisclosure } from '@mantine/hooks';
import { use, useState } from 'react';
import { IoApps } from 'react-icons/io5';

import IconButton from '../../common/components/buttons/IconButton';
import NavigationMenu from '../../common/components/navigation-menu/NavigationMenu';
import { PresetContext } from '../../common/context/PresetContext';
import { RundownScopeProvider, useRundownScope } from '../../common/context/RundownScopeContext';
import { useWindowTitle } from '../../common/hooks/useWindowTitle';
import { getIsNavigationLocked } from '../../externals';
import { RundownContextMenu } from '../../features/rundown/rundown-context-menu/RundownContextMenu';
import EntryEditModal from './cuesheet-edit-modal/EntryEditModal';
import CuesheetOverview from './cuesheet-overview/CuesheetOverview';
import CuesheetTableWrapper from './CuesheetTableWrapper';
import { useApplyCuesheetPolicy } from './useApplyCuesheetPolicy';
import { FOLLOW_LOADED_RUNDOWN_ID, useCuesheetRundownSelection } from './useCuesheetRundownSelection';

import styles from './CuesheetPage.module.scss';

export default function CuesheetPage() {
  'use memo';
  const rundownSelection = useCuesheetRundownSelection();
  const { selectedRundownId } = rundownSelection;

  useWindowTitle('Cuesheet');

  return (
    <RundownScopeProvider rundownId={selectedRundownId === FOLLOW_LOADED_RUNDOWN_ID ? null : selectedRundownId}>
      <RundownContextMenu />
      <EntryEditModal />
      <Cuesheet rundownSelection={rundownSelection} />
    </RundownScopeProvider>
  );
}

interface CuesheetProps {
  rundownSelection: ReturnType<typeof useCuesheetRundownSelection>;
}

function Cuesheet({ rundownSelection }: CuesheetProps) {
  'use memo';
  const [isMenuOpen, menuHandler] = useDisclosure();
  const [optionsSlot, setOptionsSlot] = useState<HTMLDivElement | null>(null);
  const preset = use(PresetContext);
  const { isLoaded } = useRundownScope();
  const { cuesheetMode, setCuesheetMode } = useApplyCuesheetPolicy(preset, { canRunMode: isLoaded });

  return (
    <>
      <NavigationMenu isOpen={isMenuOpen} onClose={menuHandler.close} />
      <div className={styles.tableWrapper} data-testid='cuesheet'>
        <CuesheetOverview
          navElements={
            !getIsNavigationLocked() && (
              <IconButton
                aria-label='Toggle navigation'
                variant='ghosted-white'
                size='large'
                onClick={menuHandler.open}
              >
                <IoApps />
              </IconButton>
            )
          }
          cuesheetMode={cuesheetMode}
          setCuesheetMode={setCuesheetMode}
          optionsRef={setOptionsSlot}
          {...rundownSelection}
        />
        <CuesheetTableWrapper cuesheetMode={cuesheetMode} optionsSlot={optionsSlot} />
      </div>
    </>
  );
}
