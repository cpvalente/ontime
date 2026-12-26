import { MaybeNumber, MaybeString, OntimeEvent, Settings, TimeFormat, URLPreset } from 'ontime-types';
import {
  MILLIS_PER_HOUR,
  MILLIS_PER_MINUTE,
  MILLIS_PER_SECOND,
  dayInMs,
  formatFromMillis,
  getExpectedScheduleTimes,
  getExpectedStart,
} from 'ontime-utils';

import { FORMAT_12, FORMAT_24 } from '../../viewerConfig';
import { APP_SETTINGS, URL_PRESETS } from '../api/constants';
import { useExpectedStartData } from '../hooks/useSocket';
import { ontimeQueryClient } from '../queryClient';
import { getLockedPresetAlias } from './urlPresets';

/**
 * Returns current time in milliseconds from midnight
 * @returns {number}
 */
export function nowInMillis(): number {
  const now = new Date();

  // extract milliseconds since midnight
  let elapsed = now.getHours() * MILLIS_PER_HOUR;
  elapsed += now.getMinutes() * MILLIS_PER_MINUTE;
  elapsed += now.getSeconds() * MILLIS_PER_SECOND;
  elapsed += now.getMilliseconds();

  return elapsed;
}

export function normaliseWallClock(time: number): number {
  const timeOfDay = time % dayInMs;
  return timeOfDay < 0 ? timeOfDay + dayInMs : timeOfDay;
}

/**
 * @description Resolves format from the preset the page is locked to, or the url
 * @return {string|null} A format string like "hh:mm:ss a" or null
 */
function getFormatFromParams(): MaybeString {
  const { pathname, search } = document.location;
  const params = new URLSearchParams(search);

  // the parameters of a locked preset are not in the url
  const alias = getLockedPresetAlias(pathname);
  if (alias === null) return params.get('timeformat');

  const presets: URLPreset[] | undefined = ontimeQueryClient.getQueryData(URL_PRESETS);
  const preset = presets?.find((preset) => preset.enabled && preset.alias === alias);
  return new URLSearchParams(preset?.search).get('timeformat') ?? params.get('timeformat');
}

/**
 * Gets the format options from the applicaton settings
 * @returns a string equivalent to the format, ie: hh:mm:ss a or HH:mm:ss
 */
export function getFormatFromSettings(): TimeFormat {
  const settings: Settings | undefined = ontimeQueryClient.getQueryData(APP_SETTINGS);
  return settings?.timeFormat ?? '24';
}

export function getDefaultFormat(
  currentSettings?: TimeFormat,
  format12: string = FORMAT_12,
  format24: string = FORMAT_24,
): string {
  if (currentSettings === '12') {
    return format12;
  }
  return format24;
}

function resolveTimeFormat(fallback12: string, fallback24: string): string {
  // if the user has an option, we use that
  const formatFromParams = getFormatFromParams();
  if (formatFromParams) {
    return formatFromParams;
  }

  // otherwise we use the view defined, with respect to the 12-24 hour settings
  const formatFromSettings = getFormatFromSettings();
  if (formatFromSettings === '12') {
    return fallback12;
  }

  return fallback24;
}

/**
 * Formats a time for a field where it is edited
 * The format in the URL is for display, eg: one without seconds would lose them once the field is submitted
 */
export function formatTimeForInput(milliseconds: number): string {
  return formatTime(milliseconds, undefined, (format12, format24) =>
    getDefaultFormat(getFormatFromSettings(), format12, format24),
  );
}

type FormatOptions = {
  format12?: string;
  format24?: string;
  override?: MaybeString;
};

/**
 * @description viewer specific utility function to format a date in 12 or 24 hour format
 * @param {MaybeNumber} milliseconds
 * @param {object} [options]
 * @param {string} [options.format.format12] format string if 12 hour time
 * @param {string} [options.format.format24] format string if 24 hour time
 * @param {Function} resolver DI for testing
 * @return {string}
 */
export const formatTime = (
  milliseconds: MaybeNumber,
  options?: FormatOptions,
  resolver = resolveTimeFormat,
): string => {
  if (milliseconds === null) {
    return '...';
  }

  const timeFormat = options?.override ?? resolver(options?.format12 ?? FORMAT_12, options?.format24 ?? FORMAT_24);
  const display = formatFromMillis(Math.abs(milliseconds), timeFormat);

  const isNegative = milliseconds < 0;
  return `${isNegative ? '-' : ''}${display}`;
};

/** Removes the seconds, and what separates them, from a format string */
export function removeSecondsFromFormat(format: string): string {
  return format.replace(/[^a-zA-Z]*s{1,2}(?:[^a-zA-Z]*S+)?/g, '');
}

/**
 * Formats a time of day in the schedule, eg: in lists, where seconds are noise
 * It follows the time format of the view and the settings, clocks and timers show the format as it is
 */
export function formatScheduleTime(milliseconds: MaybeNumber): string {
  const timeOfDay = milliseconds === null ? null : normaliseWallClock(milliseconds);
  return formatTime(timeOfDay, { format12: 'h:mm a', format24: 'HH:mm' }, (format12, format24) =>
    removeSecondsFromFormat(resolveTimeFormat(format12, format24)),
  );
}

/**
 * Handles case for formatting a duration time
 * eg: "1h 0m 0s" or "0h 30m"
 */
export function formatDuration(duration: number, hideSeconds = true): string {
  // durations should never be negative, we handle it here to flag if there is an issue in future
  if (duration <= 0) {
    return '0m';
  }

  const hours = Math.floor(duration / MILLIS_PER_HOUR);
  const minutes = Math.floor((duration % MILLIS_PER_HOUR) / MILLIS_PER_MINUTE);

  let result = '';
  if (hours > 0) {
    result += `${hours}h`;
  }
  if (minutes > 0) {
    result += `${minutes}m`;
  }

  if (!hideSeconds) {
    const remainingMs = duration % MILLIS_PER_MINUTE;
    const exactSeconds = remainingMs / MILLIS_PER_SECOND;
    // cap at 59 to avoid showing 60s
    const seconds = Math.min(59, Math.ceil(exactSeconds));

    if (seconds > 0) {
      result += `${seconds}s`;
    }
  }

  return result;
}

/**
 * @param totalGap accumulated gap from the current event
 * @param overlapPush how late overlaps push the event, even when the loaded event is on time
 * @param isLinkedToLoaded is this event part of a chain linking back to the current loaded event
 * @returns
 */
export function useTimeUntilExpectedStart(
  // typed like this to make it very clear what the data is
  event: Pick<OntimeEvent, 'timeStart' | 'dayOffset' | 'delay'> | null,
  state: {
    totalGap: number;
    overlapPush: number;
    isLinkedToLoaded: boolean;
  },
): number {
  const { offset, currentDay, scheduleShift, clock } = useExpectedStartData();
  if (event === null) return 0;

  const expectedStart = getExpectedStart({ ...event }, { ...state, currentDay, offset, scheduleShift });
  return expectedStart - clock;
}

/** How a view counts to an event: with seconds in the last minutes */
export function formatTimeUntil(timeToStart: number): string {
  return formatDuration(timeToStart, timeToStart > 10 * MILLIS_PER_MINUTE);
}

export function getExpectedTimesFromExtendedEvent(
  event: Parameters<typeof getExpectedScheduleTimes>[0],
  state: ReturnType<typeof useExpectedStartData>,
) {
  const times = getExpectedScheduleTimes(event, state);
  return { ...times, timeToStart: event === null ? 0 : times.expectedStart - state.clock };
}
