import { TimerType } from 'ontime-types';

import { useMessagePreview } from '../../../common/hooks/useSocket';
import { getPreviewState, PreviewState } from './timerPreview.utils';

import style from './TimerPreviewState.module.scss';

const previewStateLabel: Record<PreviewState, string> = {
  onAir: 'On air',
  paused: 'Paused',
  overtime: 'Overtime',
  waiting: 'Waiting',
  loaded: 'Loaded',
  stopped: 'Stopped',
  blackout: 'Blackout',
};

const timerTypeLabel: Record<TimerType, string> = {
  [TimerType.CountDown]: 'Count down',
  [TimerType.CountUp]: 'Count up',
  [TimerType.Clock]: 'Clock',
  [TimerType.None]: 'No timer',
};

/** What the screens show, in words */
export default function TimerPreviewState() {
  const { countToEnd, timerType, playback, phase, blackout } = useMessagePreview();
  const state = getPreviewState(playback, phase, blackout);

  return (
    <>
      <span className={style.state} data-state={state}>
        {previewStateLabel[state]}
      </span>
      {timerType && (
        <span>
          {timerTypeLabel[timerType]}
          {countToEnd && ' to end'}
        </span>
      )}
    </>
  );
}
