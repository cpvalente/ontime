import {
  MaybeNumber,
  MessageState,
  OntimeEvent,
  Playback,
  RundownEntries,
  TimerMessage,
  TimerPhase,
  TimerState,
  TimerType,
} from 'ontime-types';
import { isPlaybackActive } from 'ontime-utils';

import { getFormattedTimer, getPropertyValue, getTimerByType } from '../common/viewUtils';

/**
 * Whether a message should be shown
 */
export function getShowMessage(message: TimerMessage): boolean {
  return message.text !== '' && message.visible;
}

/**
 * Whether the playback is playing
 */
export function getIsPlaying(playback: Playback): boolean {
  return playback === Playback.Play || playback === Playback.Roll;
}

/**
 * Gets the total time from the duration and added time of an event
 */
export function getTotalTime(duration: MaybeNumber, addedTime: MaybeNumber): number {
  return (duration ?? 0) + (addedTime ?? 0);
}

/**
 * Whether the progress bar should be shown for this timer type
 */
export function getShowProgressBar(timerType: TimerType) {
  return timerType !== TimerType.None && timerType !== TimerType.Clock;
}

/**
 * Whether the clock should be shown with this timer type
 */
export function getShowClock(timerType: TimerType) {
  return timerType !== TimerType.Clock;
}

const fontSizeMap: { [key: number]: number } = {
  4: 28, // 9:01
  5: 28, // -9:01, 10:01, 9 min
  6: 25, // -10:01, 10 min
  8: 18, // 23:01:01
  9: 18, // -23:01:01
};

/**
 * Finds a font size that fits the timer in the screen
 * Unfortunately hand tweaked
 */
export function getEstimatedFontSize(stageTimer: string, secondaryContent?: string): number {
  const stageTimerCharacters = stageTimer.length;
  let timerFontSize = (100 / (stageTimerCharacters - 1)) * 1.25;

  if (fontSizeMap[stageTimerCharacters]) {
    timerFontSize = fontSizeMap[stageTimerCharacters];
  }

  // we need to shrink the timer if the external is going to be there
  // this number has been tweaked to fit in a landscape mobile screen
  if (secondaryContent) {
    timerFontSize *= 0.6;
  }

  return timerFontSize;
}

/**
 * which, if any, modifier should be shown at any time
 */
export function getShowModifiers(
  timerType: TimerType,
  countToEnd: boolean,
  phase: TimerPhase,
  freezeOvertime: boolean,
  freezeMessage: string,
  hidePhase: boolean,
) {
  if (hidePhase) {
    return {
      showEndMessage: false,
      showFinished: false,
      showWarning: false,
      showDanger: false,
    };
  }

  const showModifiers = timerType === TimerType.CountDown || countToEnd;
  if (!showModifiers) {
    return {
      showEndMessage: false,
      showFinished: false,
      showWarning: false,
      showDanger: false,
    };
  }

  return {
    showEndMessage: phase === TimerPhase.Overtime && freezeOvertime && freezeMessage !== '',
    showFinished: phase === TimerPhase.Overtime,
    showWarning: phase === TimerPhase.Warning,
    showDanger: phase === TimerPhase.Danger,
  };
}

/**
 * Resolves the aux timer value selected as the secondary source, if any
 */
export function getCurrentAux(
  message: MessageState,
  auxTimer: { aux1: MaybeNumber; aux2: MaybeNumber; aux3: MaybeNumber },
): MaybeNumber {
  switch (message.timer.secondarySource) {
    case 'aux1':
      return auxTimer.aux1;
    case 'aux2':
      return auxTimer.aux2;
    case 'aux3':
      return auxTimer.aux3;
    default:
      return null;
  }
}

/**
 * What, if anything, should be displayed in the secondary field
 */
export function getSecondaryDisplay(
  message: MessageState,
  currentAux: MaybeNumber,
  localisedMinutes: string,
  removeSeconds: boolean,
  removeLeadingZero: boolean,
  hideSecondary: boolean,
): string | undefined {
  if (hideSecondary) {
    return;
  }
  if (
    message.timer.secondarySource === 'aux1' ||
    message.timer.secondarySource === 'aux2' ||
    message.timer.secondarySource === 'aux3'
  ) {
    return getFormattedTimer(currentAux, TimerType.CountDown, localisedMinutes, {
      removeSeconds,
      removeLeadingZero,
    });
  }
  if (message.timer.secondarySource === 'secondary' && message.secondary) {
    return message.secondary;
  }
  return;
}

export interface ViewTimer {
  time: TimerState;
  timerType: TimerType;
  countToEnd: boolean;
  isGroup: boolean;
}

/**
 * The group timer leads unless swap brings the event timer back,
 * an operator's secondary source keeps the secondary line and leaves swap to act on it
 */
export function getGroupTimerLeads(
  hasGroupTimer: boolean,
  timerMessage: Pick<TimerMessage, 'swap' | 'secondarySource'>,
) {
  return hasGroupTimer && !(timerMessage.swap && timerMessage.secondarySource === null);
}

/**
 * Which timer takes the main spot, and which, if any, takes the secondary line
 * The returned swap is what is left for getTimerSpots once the timers are placed
 */
export function resolveViewTimers(
  event: { time: TimerState; timerType: TimerType; countToEnd: boolean },
  group: { time: TimerState | null; timerType: TimerType },
  timerMessage: Pick<TimerMessage, 'swap' | 'secondarySource'>,
): { main: ViewTimer; secondary: ViewTimer | null; swap: boolean } {
  const eventTimer: ViewTimer = { ...event, isGroup: false };
  if (group.time === null) {
    return { main: eventTimer, secondary: null, swap: timerMessage.swap };
  }

  const groupTimer: ViewTimer = {
    // before the group starts its phase mirrors the event, a group only signals overtime
    time: { ...group.time, phase: group.time.phase === TimerPhase.Overtime ? TimerPhase.Overtime : TimerPhase.Default },
    timerType: group.timerType === TimerType.CountUp ? TimerType.CountUp : TimerType.CountDown,
    // a group always has a budget, so overtime shows in either direction
    countToEnd: true,
    isGroup: true,
  };

  if (!getGroupTimerLeads(true, timerMessage)) {
    return { main: eventTimer, secondary: groupTimer, swap: false };
  }

  if (timerMessage.secondarySource !== null) {
    return { main: groupTimer, secondary: null, swap: timerMessage.swap };
  }

  // a clock or hidden timer would say nothing about the event on the secondary line
  const eventSecondaryType = event.timerType === TimerType.CountUp ? TimerType.CountUp : TimerType.CountDown;
  return { main: groupTimer, secondary: { ...eventTimer, timerType: eventSecondaryType }, swap: false };
}

/**
 * Formats a timer for the secondary line
 */
export function getSecondaryTimerDisplay(
  timer: ViewTimer,
  localisedMinutes: string,
  removeSeconds: boolean,
  removeLeadingZero: boolean,
  hideSecondary: boolean,
): string | undefined {
  if (hideSecondary) {
    return;
  }
  // secondary timers are never clocks, so the clock value is not needed
  const value = getTimerByType(false, timer.timerType, 0, timer.time);
  return getFormattedTimer(value, timer.timerType, localisedMinutes, { removeSeconds, removeLeadingZero });
}

/** Swap puts the secondary content in the main spot, only while there is any */
export function getTimerSpots(
  timer: string,
  secondaryContent: string | undefined,
  swap: boolean,
  secondaryIsText: boolean,
) {
  if (swap && secondaryContent) {
    // free text cannot use the timer's size estimate, it is fitted to the spot instead
    return { main: secondaryContent, secondary: timer, isSwapped: true, fitMain: secondaryIsText };
  }
  return { main: timer, secondary: secondaryContent, isSwapped: false, fitMain: false };
}

/**
 * What should we be showing in the cards?
 */
export function getCardData(
  eventNow: OntimeEvent | null,
  eventNext: OntimeEvent | null,
  mainSource: keyof OntimeEvent | null | 'none',
  secondarySource: keyof OntimeEvent | null | 'none',
  playback: Playback,
  phase: TimerPhase,
  entries: RundownEntries,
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

  // pending roll timers would be classified as active
  const hasActiveTimer = isPlaybackActive(playback) && phase !== TimerPhase.Pending;

  // if we are loaded, we show the upcoming event as next
  const nowMain = hasActiveTimer ? getPropertyValue(eventNow, mainSource ?? 'title') : undefined;
  const nowSecondary = hasActiveTimer ? getPropertyValue(eventNow, secondarySource, entries) : undefined;
  const nextMain = hasActiveTimer
    ? getPropertyValue(eventNext, mainSource ?? 'title')
    : getPropertyValue(eventNow, mainSource ?? 'title');
  const nextSecondary = hasActiveTimer
    ? getPropertyValue(eventNext, secondarySource, entries)
    : getPropertyValue(eventNow, secondarySource, entries);

  return {
    showNow: mainSource !== 'none' && (Boolean(nowMain) || Boolean(nowSecondary)),
    nowMain,
    nowSecondary,
    showNext: mainSource !== 'none' && (Boolean(nextMain) || Boolean(nextSecondary)),
    nextMain,
    nextSecondary,
  };
}

/**
 * Whether the end of timer sound should play for a given phase transition
 * We only sound the transition into overtime from a phase that was already counting,
 * which keeps a client that connects or reloads mid-overtime silent
 */
export function shouldPlayEndSound(previousPhase: TimerPhase | null, phase: TimerPhase): boolean {
  if (phase !== TimerPhase.Overtime) {
    return false;
  }

  return (
    previousPhase === TimerPhase.Default || previousPhase === TimerPhase.Warning || previousPhase === TimerPhase.Danger
  );
}
