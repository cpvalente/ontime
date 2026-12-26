import { Playback, TimerPhase } from 'ontime-types';
import { isPlaybackActive } from 'ontime-utils';

export type EventStatus = 'done' | 'loaded' | 'live' | 'future';

/** Whether the loaded event has started, an event which is loaded or waits for its time in roll is not live */
export function getIsLive(playback: Playback, phase: TimerPhase): boolean {
  return isPlaybackActive(playback) && phase !== TimerPhase.Pending;
}

interface EventState {
  isPast: boolean;
  isLoaded: boolean;
  /** whether the loaded event has started */
  isLive: boolean;
}

/** Where an event is in the show, the same in every view */
export function getEventStatus({ isPast, isLoaded, isLive }: EventState): EventStatus {
  if (isLoaded) return isLive ? 'live' : 'loaded';
  return isPast ? 'done' : 'future';
}

/** Whether an event which did not start was expected to */
export function getIsDue(timeToStart: number): boolean {
  return timeToStart <= 0;
}
