import { Playback, TimerMessage, TimerPhase } from 'ontime-types';

export type PreviewState = 'blackout' | 'overtime' | 'paused' | 'waiting' | 'onAir' | 'armed' | 'stopped';

export function getPreviewState(playback: Playback, phase: TimerPhase, blackout: boolean): PreviewState {
  if (blackout) return 'blackout';
  if (phase === TimerPhase.Overtime) return 'overtime';
  if (playback === Playback.Pause) return 'paused';
  // roll holds here until the next start time
  if (phase === TimerPhase.Pending) return 'waiting';
  if (playback === Playback.Play || playback === Playback.Roll) return 'onAir';
  if (playback === Playback.Armed) return 'armed';
  return 'stopped';
}

/**
 * Whether the group timer is in the main spot, as the timer views decide it
 * Swap only takes effect with something to swap in, and the event pick only shows while the event counts
 */
export function getShowsGroup(
  groupLeads: boolean,
  swap: boolean,
  secondarySource: TimerMessage['secondarySource'],
  hasEventOnSecondary: boolean,
): boolean {
  if (!groupLeads) return false;
  const isSwapped = swap && secondarySource !== null && (secondarySource !== 'event' || hasEventOnSecondary);
  return !isSwapped;
}
