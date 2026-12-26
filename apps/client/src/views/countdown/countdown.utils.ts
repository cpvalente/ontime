import {
  Duration,
  EntryId,
  MaybeNumber,
  OntimeEntry,
  OntimeEvent,
  OntimeGroup,
  OntimeReport,
  Playback,
  PlayableEvent,
  isOntimeEvent,
  isOntimeGroup,
  isPlayableEvent,
} from 'ontime-types';
import { MILLIS_PER_MINUTE, getExpectedScheduleTimes, millisToString, removeLeadingZero } from 'ontime-utils';

import { useCountdownSocket } from '../../common/hooks/useSocket';
import { EventStatus, getEventStatus } from '../../common/utils/eventStatus';
import { ExtendedEntry } from '../../common/utils/rundownMetadata';
import { formatDuration, formatScheduleTime } from '../../common/utils/time';
import { type TranslationKey, useTranslation } from '../../translation/TranslationProvider';

/**
 * Parses string as a title
 */
export function sanitiseTitle(title: string | null) {
  return title ?? '{no title}';
}

export type ProgressStatus = EventStatus | 'pending' | 'skipped';
type TimerMessage = Record<ProgressStatus, TranslationKey>;

export const timerProgress: TimerMessage = {
  skipped: 'countdown.skipped',
  future: 'countdown.to_start',
  due: 'timeline.due',
  live: 'timeline.live',
  pending: 'countdown.waiting',
  loaded: 'countdown.loaded',
  done: 'timeline.done',
};

/**
 * Returns a parsed timer and relevant status message
 * Handles events in different days but disregards whether an event has actually played
 */
export function useSubscriptionDisplayData(
  subscribedEvent: CountdownTarget & { endedAt: MaybeNumber; expectedStart: number },
): { status: ProgressStatus; statusDisplay: string; timeDisplay: string } {
  const { playback, isLive, current, clock } = useCountdownSocket();
  const { getLocalizedString } = useTranslation();

  if (subscribedEvent.skip) {
    return { status: 'skipped', statusDisplay: getLocalizedString(timerProgress['skipped']), timeDisplay: '' };
  }

  const bigDuration = (value: number) => {
    if (value <= 0) return getLocalizedString('countdown.overtime').toUpperCase();
    if (value < MILLIS_PER_MINUTE * 10) {
      return removeLeadingZero(millisToString(value));
    }

    // the text comes from the user, a function keeps replacement patterns in it from being applied
    return formatDuration(value).replace('m', () => `${getLocalizedString('common.minutes')} `);
  };

  if (subscribedEvent.isLoaded) {
    if (!isLive) {
      return {
        status: 'loaded',
        statusDisplay: getLocalizedString(timerProgress['loaded']),
        timeDisplay: bigDuration(subscribedEvent.duration),
      };
    }

    return {
      status: 'live',
      statusDisplay: getLocalizedString(timerProgress['live']),
      timeDisplay: bigDuration(current ?? 0),
    };
  }

  if (playback === Playback.Stop || playback === Playback.Armed) {
    return {
      status: 'pending',
      statusDisplay: getLocalizedString(timerProgress['pending']),
      timeDisplay: ' ',
    };
  }

  const timeToStart = subscribedEvent.expectedStart - clock;
  const status = getEventStatus({ isPast: subscribedEvent.isPast, isLoaded: false, isLive, timeToStart });

  if (status === 'done') {
    return {
      status,
      statusDisplay: getLocalizedString(timerProgress['done']),
      // an event which was jumped over never ran, so there is no time to show
      timeDisplay: subscribedEvent.endedAt === null ? '' : formatScheduleTime(subscribedEvent.endedAt),
    };
  }

  if (status === 'due') {
    return {
      status,
      statusDisplay: getLocalizedString(timerProgress['future']), // We use future here on purpose for the look of it
      timeDisplay: getLocalizedString(timerProgress['due']).toUpperCase(),
    };
  }

  return {
    status: 'future',
    statusDisplay: getLocalizedString(timerProgress['future']),
    timeDisplay: bigDuration(timeToStart),
  };
}

/**
 * Adds a set of subscriptions to the URL parameters
 */
export function makeSubscriptionsUrl(urlRef: string, subscriptions: EntryId[]) {
  const url = new URL(urlRef);
  const newParams = new URLSearchParams();

  // copy existing parameters except for 'sub'
  for (const [key, value] of url.searchParams.entries()) {
    if (key !== 'sub') {
      newParams.append(key, value);
    }
  }

  // add new subscriptions
  subscriptions.forEach((id) => {
    newParams.append('sub', id);
  });

  url.search = newParams.toString();

  return url;
}

type CountdownCandidate = ExtendedEntry<OntimeEvent | OntimeGroup>;

/**
 * Finds what to choose from by title or cue
 * A group shows with the events which match, and with all its events when its own title matches
 */
export function filterCandidates(candidates: CountdownCandidate[], query: string): CountdownCandidate[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return candidates;

  const matches = (entry: CountdownCandidate) =>
    entry.title.toLowerCase().includes(needle) || (isOntimeEvent(entry) && entry.cue.toLowerCase().includes(needle));

  const matchedGroups = new Set<EntryId>();
  const groupsWithMatches = new Set<EntryId>();
  for (const entry of candidates) {
    if (!matches(entry)) continue;
    if (isOntimeGroup(entry)) matchedGroups.add(entry.id);
    else if (entry.parent) groupsWithMatches.add(entry.parent);
  }

  return candidates.filter((entry) => {
    if (isOntimeGroup(entry)) return matchedGroups.has(entry.id) || groupsWithMatches.has(entry.id);
    return matches(entry) || (entry.parent !== null && matchedGroups.has(entry.parent));
  });
}

/** Puts what can be chosen in sections, where a group heads its events */
export function getCandidateSections(candidates: CountdownCandidate[]) {
  const sections: { group: ExtendedEntry<OntimeGroup> | null; events: ExtendedEntry<OntimeEvent>[] }[] = [];

  for (const entry of candidates) {
    if (isOntimeGroup(entry)) {
      sections.push({ group: entry, events: [] });
      continue;
    }

    const lastGroup = sections.at(-1)?.group;
    if (lastGroup && lastGroup.id === entry.parent) {
      sections.at(-1)?.events.push(entry);
    } else {
      sections.push({ group: null, events: [entry] });
    }
  }

  return sections;
}

/** Events remain subscribable when skipped; groups still need a playable countdown target. */
export function getCountdownCandidates(rundown: ExtendedEntry<OntimeEntry>[]): CountdownCandidate[] {
  return rundown.filter((entry): entry is CountdownCandidate => {
    if (isOntimeEvent(entry)) return true;
    return (
      isOntimeGroup(entry) &&
      rundown.some((child) => isOntimeEvent(child) && isPlayableEvent(child) && child.parent === entry.id)
    );
  });
}

/**
 * Returns an array of events subscribed events ordered by scheduled
 * Since the original array is already ordered, we simply filter out the events
 * which are not in the subscriptions list.
 */
export function getOrderedSubscriptions<T extends OntimeEntry>(subscriptions: EntryId[], playableEvents: T[]): T[] {
  return playableEvents.filter((event) => subscriptions.includes(event.id));
}

/**
 * A subscription target normalised to the event-shaped object the countdown display consumes.
 * For events this is a pass-through; for groups it carries the group identity and display data
 * while deriving timing from the group's first playable child (see resolveSubscriptionTarget).
 */
export type CountdownTarget = ExtendedEntry<OntimeEvent> & {
  isGroup?: boolean;
  targetId?: EntryId; // child entry used for countdown/live/armed state checks
  reportId?: EntryId; // entry used for the report lookup (e.g. last child of a group)
  liveEntry?: ExtendedEntry<OntimeEvent> | null; // the running child while a group is live
  lastEntry?: ExtendedEntry<OntimeEvent>; // the last child of a group
};

export type CountdownEvent = CountdownTarget & ReturnType<typeof getExpectedScheduleTimes> & { endedAt: MaybeNumber };

/**
 * Resolves a subscription (event or group) into an event-shaped countdown target.
 * - Events are returned unchanged.
 * - Groups count down to their first playable child while displaying the group identity.
 *   Status is group-aware: live while any child is loaded, past only once the whole group has finished.
 * Returns null when a group has no playable children (nothing to count down to).
 */
export function resolveSubscriptionTarget(
  entry: ExtendedEntry<OntimeEvent | OntimeGroup>,
  flatRundown: ExtendedEntry<OntimeEntry>[],
): CountdownTarget | null {
  if (!isOntimeGroup(entry)) {
    return entry;
  }

  const children = flatRundown.filter(
    (item): item is ExtendedEntry<PlayableEvent> =>
      isOntimeEvent(item) && isPlayableEvent(item) && item.parent === entry.id,
  );

  if (children.length === 0) {
    return null;
  }

  const firstChild = children[0];
  const lastChild = children[children.length - 1];
  const liveEntry = children.find((child) => child.isLoaded) ?? null;
  const isLoaded = liveEntry !== null;
  const isPast = !isLoaded && lastChild.isPast;

  return {
    // timing derives from the first playable child
    ...firstChild,
    // group identity and display data
    id: entry.id,
    parent: null,
    title: entry.title,
    colour: entry.colour,
    note: entry.note,
    custom: entry.custom,
    duration: entry.duration,
    countToEnd: false,
    // group-aware status
    isLoaded,
    isPast,
    // group markers
    isGroup: true,
    targetId: firstChild.id,
    reportId: lastChild.id,
    liveEntry,
    lastEntry: lastChild,
  };
}

/**
 * A subscribed group along with the subscribed events which belong to it.
 * Events without a subscribed parent group form their own section with no group.
 */
export type CountdownSection = {
  group: CountdownTarget | null;
  events: CountdownTarget[];
};

/**
 * Folds the flat, rundown ordered subscription targets into sections.
 * A group opens a section which absorbs the following targets that declare it as parent,
 * which allows the group to be rendered as a sticky header for its own events.
 */
export function groupSubscriptionTargets(targets: CountdownTarget[]): CountdownSection[] {
  const sections: CountdownSection[] = [];

  for (const target of targets) {
    // resolveSubscriptionTarget spreads the first child, so we cannot rely on the entry type here
    if (target.isGroup) {
      sections.push({ group: target, events: [] });
      continue;
    }

    const previousSection = sections.at(-1);
    if (previousSection?.group?.id === target.parent) {
      previousSection.events.push(target);
      continue;
    }

    sections.push({ group: null, events: [target] });
  }

  return sections;
}

export function extendEventData(
  event: CountdownTarget,
  currentDay: number,
  scheduleShift: Duration,
  offset: number,
  reportData: OntimeReport,
): CountdownEvent {
  const state = { currentDay, scheduleShift, offset };
  const times = getExpectedScheduleTimes(event, state);
  // gaps and delays inside a group move its events apart, so it ends when its last event does
  if (event.lastEntry) {
    const { plannedEnd, expectedEnd } = getExpectedScheduleTimes(event.lastEntry, state);
    times.plannedEnd = plannedEnd;
    times.expectedEnd = expectedEnd;
  }

  const { endedAt } = reportData[event.reportId ?? event.id] ?? { endedAt: null };
  return { ...event, ...times, endedAt };
}
