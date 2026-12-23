import { type MaybeNumber, type OntimeEvent, Playback, TimerType } from 'ontime-types';
import { MILLIS_PER_SECOND, millisToString } from 'ontime-utils';

import type { AutomationState } from '../../api-data/automation/automation.utils.js';

type LiveState = Pick<AutomationState, 'timer' | 'offset' | 'eventNow' | 'eventNext'>;

/** What is live, how long is left, how late the show is and what comes next, for an agent to repeat to the user */
export function getLiveSummary({ timer, offset, eventNow, eventNext }: LiveState): string {
  if (timer.playback === Playback.Stop || eventNow === null) return 'Nothing is loaded.';
  if (timer.playback === Playback.Armed) return `${nameEvent(eventNow)} is loaded and armed, not started.`;
  if (timer.playback === Playback.Roll && timer.secondaryTimer !== null) {
    return `Roll is waiting to start ${nameEvent(eventNow)} in ${formatDuration(timer.secondaryTimer)}.`;
  }

  const status = timer.playback === Playback.Pause ? 'paused' : 'live';
  const isOver = timer.current !== null && timer.current < 0;
  const sentences = [
    `${nameEvent(eventNow)} is ${status}, ${formatDuration(timer.current)} ${isOver ? 'over time' : 'remaining'}.`,
    `The show is ${formatOffset(offset.current)}.`,
  ];

  if (eventNext) sentences.push(`Next: ${nameEvent(eventNext)}.`);
  return sentences.join(' ');
}

function nameEvent({ cue, title }: OntimeEvent): string {
  return [cue && `cue ${cue}`, title && `"${title}"`].filter(Boolean).join(' ') || 'an event without a name';
}

/** the sign is dropped after rounding, so overtime reads as it does on the timer */
function formatDuration(duration: MaybeNumber): string {
  return millisToString(duration, { direction: TimerType.CountDown }).replace('-', '');
}

function formatOffset(offset: number): string {
  if (Math.abs(offset) < MILLIS_PER_SECOND) return 'on schedule';
  return `${formatDuration(offset)} ${offset > 0 ? 'behind' : 'ahead of'} schedule`;
}
