import { IoSettingsOutline } from 'react-icons/io5';

import IconButton from '../../../../common/components/buttons/IconButton';
import ConnectedControls from '../../../../common/components/connected-controls/ConnectedControls';
import useAppSettingsNavigation from '../../../app-settings/useAppSettingsNavigation';
import ControlSection from '../../control-section/ControlSection';
import { AuxTimer } from './AuxTimer';

export default function AuxTimers() {
  const { setLocation } = useAppSettingsNavigation();
  // the timer control window has no settings
  const canRename = !window.location.pathname.includes('/timercontrol');

  return (
    <ControlSection
      title='Aux timers'
      actions={
        canRename && (
          <IconButton
            size='small'
            variant='ghosted-white'
            aria-label='Name aux timers'
            title='Name aux timers'
            onClick={() => setLocation('rundown__aux-timers')}
          >
            <IoSettingsOutline />
          </IconButton>
        )
      }
    >
      <ConnectedControls>
        <AuxTimer index={1} />
        <AuxTimer index={2} />
        <AuxTimer index={3} />
      </ConnectedControls>
    </ControlSection>
  );
}
