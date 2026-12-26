import { Playback, TimerPhase } from 'ontime-types';

import { useTimer } from '../../../../common/hooks/useSocket';
import { cx } from '../../../../common/utils/styleUtils';

import style from '../RundownEvent.module.scss';

const playbackWord: Record<Playback, string> = {
  [Playback.Play]: 'Live',
  [Playback.Pause]: 'Paused',
  [Playback.Roll]: 'Roll',
  [Playback.Armed]: 'Loaded',
  [Playback.Stop]: '',
};

/** The state of the loaded event in a word, so it does not depend on colour */
export default function RundownEventState({ playback }: { playback: Playback }) {
  const { phase } = useTimer();
  const isOvertime = phase === TimerPhase.Overtime && playback !== Playback.Pause;

  return (
    <span className={cx([style.word, isOvertime && style.overtime])}>
      {isOvertime ? 'Overtime' : playbackWord[playback]}
    </span>
  );
}
