import { SimpleDirection, SimplePlayback } from 'ontime-types';
import { millisToString } from 'ontime-utils';
import { IoArrowDown, IoArrowUp, IoPause, IoPlay, IoStop } from 'react-icons/io5';

import IconButton from '../../../../common/components/buttons/IconButton';
import ConnectedControls from '../../../../common/components/connected-controls/ConnectedControls';
import TimeInput from '../../../../common/components/input/time-input/TimeInput';
import { setAuxTimer, useAuxTimerControl, useAuxTimerTime } from '../../../../common/hooks/useSocket';
import { getAuxTimerIndexedLabel } from '../../../../common/utils/auxTimerUtils';

import style from './AuxTimer.module.scss';

interface AuxTimerProps {
  index: number;
}

export function AuxTimer({ index }: AuxTimerProps) {
  const { playback, direction, name } = useAuxTimerControl(index);

  const { start, pause, stop, setDirection } = setAuxTimer;

  const label = getAuxTimerIndexedLabel(name, index);
  const isActive = playback !== SimplePlayback.Stop;
  const isCountingDown = direction === SimpleDirection.CountDown;

  return (
    <div className={style.timer} data-active={isActive || undefined}>
      <label className={style.name} htmlFor={`aux${index}`} title={label}>
        {label}
      </label>
      <AuxTimerInput index={index} isActive={isActive} />
      {/* the field stays enabled, disabling it would discard what is being typed */}
      <ConnectedControls>
        <IconButton
          size='small'
          variant='ghosted-white'
          aria-label={`${label}: counts ${isCountingDown ? 'down' : 'up'}`}
          disabled={isActive}
          onClick={() => setDirection(index, isCountingDown ? SimpleDirection.CountUp : SimpleDirection.CountDown)}
        >
          {isCountingDown ? (
            <IoArrowDown data-testid={`aux-timer-direction-${index}`} />
          ) : (
            <IoArrowUp data-testid={`aux-timer-direction-${index}`} />
          )}
        </IconButton>
        {playback === SimplePlayback.Start ? (
          <IconButton
            size='small'
            variant='ghosted-white'
            aria-label={`${label}: pause`}
            className={style.pause}
            onClick={() => pause(index)}
          >
            <IoPause data-testid={`aux-timer-pause-${index}`} />
          </IconButton>
        ) : (
          <IconButton
            size='small'
            variant='ghosted-white'
            aria-label={`${label}: start`}
            className={style.start}
            onClick={() => start(index)}
          >
            <IoPlay data-testid={`aux-timer-start-${index}`} />
          </IconButton>
        )}
        <IconButton
          size='small'
          variant='ghosted-white'
          aria-label={`${label}: stop`}
          className={style.stop}
          disabled={!isActive}
          onClick={() => stop(index)}
        >
          <IoStop data-testid={`aux-timer-stop-${index}`} />
        </IconButton>
      </ConnectedControls>
    </div>
  );
}

interface AuxTimerInputProps {
  index: number;
  isActive: boolean;
}

function AuxTimerInput({ index, isActive }: AuxTimerInputProps) {
  const time = useAuxTimerTime(index);
  const { setDuration } = setAuxTimer;

  if (isActive) {
    return (
      <div className={style.time} data-testid={`time-label-aux${index}`}>
        {millisToString(time)}
      </div>
    );
  }

  return (
    <TimeInput
      id={`aux${index}`}
      name={`aux${index}`}
      submitHandler={(_field, value) => setDuration(index, value)}
      time={time}
      placeholder={`Aux ${index}`}
      className={style.input}
    />
  );
}
