import Button from '../../../common/components/buttons/Button';
import ConnectedControls from '../../../common/components/connected-controls/ConnectedControls';
import { setMessage, useTimerViewControl } from '../../../common/hooks/useSocket';
import PipButton from '../../../views/editor/pip-timer/PipButton';
import { PipTimer } from '../../../views/editor/pip-timer/PipTimer';
import ControlSection from '../control-section/ControlSection';
import ExtractButton from '../control-section/ExtractButton';
import TimerPreviewState from './TimerPreviewState';

import style from './TimerViewControl.module.scss';

export default function TimerViewControl() {
  const { blackout, blink, swap, hasSecondary } = useTimerViewControl();

  return (
    <ControlSection
      title='Screens'
      actions={
        <>
          <TimerPreviewState />
          <PipButton />
          <ExtractButton subject='timer' location='timer' />
        </>
      }
    >
      <div className={style.preview}>
        <PipTimer inline />
      </div>
      <div className={style.toggles}>
        <ConnectedControls>
          <Button
            variant={blink ? 'primary' : 'subtle-white'}
            fluid
            aria-pressed={blink}
            onClick={() => setMessage.timerBlink(!blink)}
            data-testid='toggle timer blink'
          >
            Blink
          </Button>
          <Button
            variant={blackout ? 'primary' : 'subtle-white'}
            fluid
            aria-pressed={blackout}
            onClick={() => setMessage.timerBlackout(!blackout)}
            data-testid='toggle timer blackout'
          >
            Blackout
          </Button>
          <Button
            variant={swap ? 'primary' : 'subtle-white'}
            fluid
            aria-pressed={swap}
            disabled={!hasSecondary}
            title={hasSecondary ? 'Swap the timer and the secondary' : 'Swap needs a secondary source on screen'}
            onClick={() => setMessage.timerSwap(!swap)}
            data-testid='toggle timer swap'
          >
            Swap
          </Button>
        </ConnectedControls>
      </div>
    </ControlSection>
  );
}
