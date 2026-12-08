import { Playback, TimerPhase } from 'ontime-types';
import { IoPause, IoPlay, IoStop } from 'react-icons/io5';

import { setPlayback } from '../../../../common/hooks/useSocket';
import { getPlaybackControlState } from '../playbackControl.utils';
import TapButton from '../tap-button/TapButton';

import style from './PlaybackButtons.module.scss';

interface PlaybackButtonsProps {
  playback: Playback;
  numEvents: number;
  selectedEventIndex: number | null;
  timerPhase: TimerPhase;
}

export default function PlaybackButtons({ playback, numEvents, selectedEventIndex, timerPhase }: PlaybackButtonsProps) {
  const {
    isPlaying,
    isPaused,
    isRolling,
    disableGo,
    disablePlayPause,
    disableRoll,
    disableStop,
    playPauseAction,
    goAction,
    goLabel,
  } = getPlaybackControlState({
    playback,
    numEvents,
    selectedEventIndex,
    timerPhase,
  });

  return (
    <div className={style.buttonContainer}>
      <TapButton disabled={disableGo} onClick={goAction} aspect='fill' className={style.go}>
        {goLabel}
      </TapButton>
      <TapButton
        onClick={playPauseAction}
        disabled={disablePlayPause}
        theme={isPaused ? Playback.Pause : Playback.Play}
        active={isPlaying || isPaused}
        className={style.playPause}
      >
        {/* the icon is what a press does, the fill is the current state */}
        {isPlaying ? <IoPause /> : <IoPlay />}
      </TapButton>
      <TapButton onClick={setPlayback.stop} disabled={disableStop} theme={Playback.Stop} className={style.stop}>
        <IoStop />
      </TapButton>
      <TapButton
        onClick={setPlayback.roll}
        disabled={disableRoll}
        theme={Playback.Roll}
        active={isRolling}
        className={style.roll}
      >
        Roll
      </TapButton>
    </div>
  );
}
