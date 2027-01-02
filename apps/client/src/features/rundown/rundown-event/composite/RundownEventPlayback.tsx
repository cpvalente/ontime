import { MouseEvent, memo } from 'react';
import { IoPause, IoPlay, IoReload, IoRemoveCircle, IoRemoveCircleOutline } from 'react-icons/io5';

import IconButton from '../../../../common/components/buttons/IconButton';
import Tooltip from '../../../../common/components/tooltip/Tooltip';
import { useEntryActionsContext } from '../../../../common/context/EntryActionsContext';
import { useRundownScope } from '../../../../common/context/RundownScopeContext';
import { setEventPlayback } from '../../../../common/hooks/useSocket';
import { useIsConnected } from '../../../../common/stores/connectionStore';

import style from '../RundownEvent.module.scss';

interface RundownEventPlaybackProps {
  eventId: string;
  skip: boolean;
  isPlaying: boolean;
  isPaused: boolean;
  disablePlayback: boolean;
}

export default memo(RundownEventPlayback);
function RundownEventPlayback({ eventId, skip, isPlaying, isPaused, disablePlayback }: RundownEventPlaybackProps) {
  const isDisabled = !useIsConnected() || disablePlayback;
  const { updateEntry } = useEntryActionsContext();
  const { isLoaded: isRundownLoaded, followsLoaded } = useRundownScope();

  // playback commands act on the loaded rundown, so they cannot start an entry of another rundown
  // the split side is a reference, it does not play even while it shows the loaded rundown
  if (!isRundownLoaded || !followsLoaded) {
    return null;
  }

  const toggleSkip = (event: MouseEvent) => {
    event.stopPropagation();
    updateEntry({ id: eventId, skip: !skip });
  };

  const actionHandler = (event: MouseEvent) => {
    event.stopPropagation();
    // is playing -> pause
    // is paused -> continue
    // otherwise -> start
    if (isPlaying) {
      setEventPlayback.pause();
    } else if (isPaused) {
      setEventPlayback.start();
    } else {
      setEventPlayback.startEvent(eventId);
    }
  };

  const load = (event: MouseEvent) => {
    event.stopPropagation();
    setEventPlayback.loadEvent(eventId);
  };

  const playLabel = (() => {
    if (isPaused) return 'Continue event';
    if (isPlaying) return 'Pause event';
    return 'Start event';
  })();

  return (
    // two quick clicks on a button do not open the event for editing
    <div className={style.actions} onDoubleClick={(event) => event.stopPropagation()}>
      <Tooltip
        text='Load event'
        render={<IconButton variant='ghosted-white' disabled={isDisabled} />}
        onClick={load}
        tabIndex={-1}
        aria-label='Load event'
      >
        <IoReload className={style.flip} />
      </Tooltip>

      <Tooltip
        text={skip ? 'Unskip event' : 'Skip event'}
        render={<IconButton variant='ghosted-white' className={style.toggleSkip} />}
        onClick={toggleSkip}
        tabIndex={-1}
        aria-label={skip ? 'Unskip event' : 'Skip event'}
        aria-pressed={skip}
      >
        {skip ? <IoRemoveCircle /> : <IoRemoveCircleOutline />}
      </Tooltip>

      <Tooltip
        text={playLabel}
        render={<IconButton variant='ghosted-white' className={style.play} disabled={isDisabled} />}
        onClick={actionHandler}
        tabIndex={-1}
        aria-label={isPlaying ? 'Pause event' : 'Start event'}
      >
        {isPlaying ? <IoPause /> : <IoPlay />}
      </Tooltip>
    </div>
  );
}
