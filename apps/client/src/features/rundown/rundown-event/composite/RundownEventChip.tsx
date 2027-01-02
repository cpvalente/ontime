import { isPlaybackActive } from 'ontime-utils';

import { useRundownScope } from '../../../../common/context/RundownScopeContext';
import { usePlayback } from '../../../../common/hooks/useSocket';
import EventStatus, { EventStatusProps } from '../../common/EventStatus';

/** The report or the time until an event, which only the rundown of the show has */
export default function RundownEventChip(props: Omit<EventStatusProps, 'isActive'>) {
  const { isLoaded: isRundownLoaded } = useRundownScope();
  const playback = usePlayback();

  if (!isRundownLoaded) return null;
  return <EventStatus {...props} isActive={isPlaybackActive(playback)} />;
}
