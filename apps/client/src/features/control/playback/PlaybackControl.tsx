import { usePlaybackControl } from '../../../common/hooks/useSocket';
import AddTime from './add-time/AddTime';
import OffsetControl from './offset-control/OffsetControl';
import PlaybackButtons from './playback-buttons/PlaybackButtons';
import PlaybackTimer from './playback-timer/PlaybackTimer';

import style from './PlaybackControl.module.scss';

export default function PlaybackControl() {
  const { playback, numEvents, selectedEventIndex, timerPhase } = usePlaybackControl();

  return (
    <>
      <PlaybackTimer />
      <div className={style.controls}>
        <PlaybackButtons
          playback={playback}
          numEvents={numEvents}
          selectedEventIndex={selectedEventIndex}
          timerPhase={timerPhase}
        />
        <AddTime playback={playback} />
      </div>
      <OffsetControl />
    </>
  );
}
