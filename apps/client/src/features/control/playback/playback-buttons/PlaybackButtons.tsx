import { Playback, TimerPhase } from 'ontime-types';
import { IoPause, IoPlay, IoPlayForward, IoStop } from 'react-icons/io5';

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
    <>
      <TapButton
        disabled={disableGo}
        onClick={goAction}
        theme={goLabel === 'Start' ? 'start' : 'next'}
        className={style.go}
      >
        {goLabel}
        {goLabel === 'Next' && <IoPlayForward />}
      </TapButton>
      <TapButton
        onClick={playPauseAction}
        disabled={disablePlayPause}
        theme={isPlaying ? Playback.Pause : Playback.Play}
        label={isPlaying ? 'Pause' : isPaused ? 'Resume' : 'Play'}
      >
        {/* the icon and its colour are what a press does, the timer above shows the current state */}
        {isPlaying ? <IoPause /> : <IoPlay />}
      </TapButton>
      <TapButton onClick={setPlayback.stop} disabled={disableStop} theme={Playback.Stop} label='Stop'>
        <IoStop />
      </TapButton>
      <TapButton onClick={setPlayback.roll} disabled={disableRoll} theme={Playback.Roll} active={isRolling}>
        Roll
      </TapButton>
    </>
  );
}
