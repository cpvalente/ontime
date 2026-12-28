import { useLocalStorage } from '@mantine/hooks';
import { Playback } from 'ontime-types';
import { MILLIS_PER_HOUR } from 'ontime-utils';
import { IoAdd, IoRemove } from 'react-icons/io5';

import IconButton from '../../../../common/components/buttons/IconButton';
import TimeInput from '../../../../common/components/input/time-input/TimeInput';
import { setPlayback } from '../../../../common/hooks/useSocket';
import { useIsConnected } from '../../../../common/stores/connectionStore';

import style from './AddTime.module.scss';

interface AddTimeProps {
  playback: Playback;
}

export default function AddTime(props: AddTimeProps) {
  const { playback } = props;
  const isConnected = useIsConnected();
  const [timeInMs, setTime] = useLocalStorage({ key: 'add-time', defaultValue: 300_000 }); // 5 minutes

  const handleTimeChange = (_field: string, value: number) => {
    // cap add time to 1 hour
    setTime(Math.min(value, MILLIS_PER_HOUR));
  };

  const handleAddTime = (direction: 'add' | 'remove') => {
    // API expects input in milliseconds
    if (direction === 'add') {
      setPlayback.addTime(timeInMs);
    } else {
      setPlayback.addTime(-1 * timeInMs);
    }
  };

  const canAddTime = playback === Playback.Play || playback === Playback.Pause;
  const doDisableButtons = !isConnected || !canAddTime || timeInMs === 0;

  return (
    <div className={style.addTime}>
      <IconButton
        variant='subtle-white'
        className={style.step}
        onClick={() => handleAddTime('remove')}
        disabled={doDisableButtons}
        aria-label='Remove time'
        title='Remove time'
      >
        <IoRemove />
      </IconButton>
      <TimeInput
        name='addtime'
        submitHandler={handleTimeChange}
        time={timeInMs}
        placeholder='Add time'
        className={style.amount}
      />
      <IconButton
        variant='subtle-white'
        className={style.step}
        onClick={() => handleAddTime('add')}
        disabled={doDisableButtons}
        aria-label='Add time'
        title='Add time'
      >
        <IoAdd />
      </IconButton>
    </div>
  );
}
