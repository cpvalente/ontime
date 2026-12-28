import ConnectedControls from '../../../common/components/connected-controls/ConnectedControls';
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
      <ConnectedControls>
        <OffsetControl />
      </ConnectedControls>
      <PlaybackTimer />
      <div className={style.controls}>
        <ConnectedControls>
          <PlaybackButtons
            playback={playback}
            numEvents={numEvents}
            selectedEventIndex={selectedEventIndex}
            timerPhase={timerPhase}
          />
        </ConnectedControls>
        <AddTime playback={playback} />
      </div>
    </>
  );
}
