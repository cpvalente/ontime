import { OntimeEvent, Playback, RundownEntries, TimerPhase } from 'ontime-types';
import type { CSSProperties } from 'react';

import { enDash } from '../../common/utils/styleUtils';
import { getMainText, getPropertyValue } from '../common/viewUtils';

/**
 * Whether the progress bar should be shown
 */
export function getShowProgressBar(playback: Playback): boolean {
  return playback !== Playback.Stop;
}

/**
 * Whether the playback is pending start (ie: Roll mode waiting to start)
 */
export function getIsPendingStart(playback: Playback, phase: TimerPhase): boolean {
  return playback === Playback.Roll && phase === TimerPhase.Pending;
}

/**
 * The colour of an event for the line of its card
 */
export function getEventColour(event: OntimeEvent | null): CSSProperties {
  return { '--user-color': event?.colour || 'transparent' } as CSSProperties;
}

/**
 * What should we be showing in the cards?
 */
export function getCardData(
  eventNow: OntimeEvent | null,
  eventNext: OntimeEvent | null,
  mainSource: keyof OntimeEvent | null,
  secondarySource: keyof OntimeEvent | null,
  entries: RundownEntries,
  playback: Playback,
) {
  if (playback === Playback.Stop) {
    return {
      showNow: false,
      nowMain: undefined,
      nowSecondary: undefined,
      showNext: false,
      nextMain: undefined,
      nextSecondary: undefined,
    };
  }

  // if we are loaded, we show the upcoming event as next
  const nowMain = getMainText(eventNow, mainSource) || enDash;
  const nowSecondary = getPropertyValue(eventNow, secondarySource, entries);
  const nextMain = getMainText(eventNext, mainSource) || enDash;
  const nextSecondary = getPropertyValue(eventNext, secondarySource, entries);

  return {
    showNow: eventNow !== null,
    nowMain,
    nowSecondary,
    showNext: eventNext !== null,
    nextMain,
    nextSecondary,
  };
}
