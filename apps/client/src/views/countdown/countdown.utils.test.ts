import { OntimeEntry, OntimeEvent, OntimeGroup, OntimeReport, SupportedEntry } from 'ontime-types';
import { MILLIS_PER_HOUR, MILLIS_PER_MINUTE } from 'ontime-utils';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { ExtendedEntry } from '../../common/utils/rundownMetadata';
import { getCountdownOptionsFromParams } from './countdown.options';
import {
  CountdownTarget,
  extendEventData,
  filterCandidates,
  getCandidateSections,
  getCountdownCandidates,
  getOrderedSubscriptions,
  groupSubscriptionTargets,
  makeSubscriptionsUrl,
  resolveSubscriptionTarget,
  useSubscriptionDisplayData,
} from './countdown.utils';

/**
 * Minimal builders for the extended (metadata enriched) entries the countdown view consumes.
 * Only the fields exercised by resolveSubscriptionTarget are provided; the rest are cast away.
 */
function makeEvent(patch: Partial<ExtendedEntry<OntimeEvent>>): ExtendedEntry<OntimeEvent> {
  return {
    id: 'event',
    type: SupportedEntry.Event,
    title: 'event title',
    cue: '1',
    colour: '',
    skip: false,
    parent: null,
    timeStart: 0,
    timeEnd: 0,
    duration: 0,
    delay: 0,
    dayOffset: 0,
    gap: 0,
    countToEnd: false,
    custom: {},
    note: '',
    // metadata
    totalGap: 0,
    overlapPush: 0,
    isLinkedToLoaded: false,
    isLoaded: false,
    isPast: false,
    ...patch,
  } as ExtendedEntry<OntimeEvent>;
}

function makeGroup(patch: Partial<ExtendedEntry<OntimeGroup>>): ExtendedEntry<OntimeGroup> {
  return {
    id: 'group',
    type: SupportedEntry.Group,
    title: 'group title',
    colour: '#abcdef',
    note: 'group note',
    entries: [],
    duration: 0,
    custom: {},
    timeStart: 0,
    timeEnd: 0,
    isPast: false,
    isLoaded: false,
    ...patch,
  } as ExtendedEntry<OntimeGroup>;
}

describe('resolveSubscriptionTarget()', () => {
  it('returns events unchanged', () => {
    const event = makeEvent({ id: 'e1' });
    const result = resolveSubscriptionTarget(event, [event]);
    expect(result).toBe(event);
  });

  it('derives group timing from the first playable child while keeping the group identity', () => {
    const group = makeGroup({ id: 'g1', title: 'Session A', colour: '#123456', duration: 5000 });
    const child1 = makeEvent({ id: 'c1', parent: 'g1', timeStart: 1000, delay: 100, dayOffset: 0, title: 'Pres 1' });
    const child2 = makeEvent({ id: 'c2', parent: 'g1', timeStart: 3000, title: 'Pres 2' });
    const flat: ExtendedEntry<OntimeEntry>[] = [group, child1, child2];

    const result = resolveSubscriptionTarget(group, flat);

    expect(result).not.toBeNull();
    // group identity and display
    expect(result?.id).toBe('g1');
    expect(result?.title).toBe('Session A');
    expect(result?.colour).toBe('#123456');
    expect(result?.isGroup).toBe(true);
    // timing comes from the first child, duration from the group
    expect(result?.timeStart).toBe(1000);
    expect(result?.delay).toBe(100);
    expect(result?.duration).toBe(5000);
    expect(result?.countToEnd).toBe(false);
    // state checks target the first child before any child is loaded
    expect(result?.targetId).toBe('c1');
    // report lookup targets the last child (session end)
    expect(result?.reportId).toBe('c2');
  });

  it('returns null for a group with no playable children', () => {
    const group = makeGroup({ id: 'g1' });
    const result = resolveSubscriptionTarget(group, [group]);
    expect(result).toBeNull();
  });

  it('skips skipped children when picking the first child', () => {
    const group = makeGroup({ id: 'g1' });
    const skipped = {
      ...makeEvent({ id: 'c0', parent: 'g1', timeStart: 500 }),
      skip: true,
    } as ExtendedEntry<OntimeEntry>;
    const playable = makeEvent({ id: 'c1', parent: 'g1', timeStart: 1500 });
    const result = resolveSubscriptionTarget(group, [group, skipped, playable]);
    expect(result?.timeStart).toBe(1500);
    expect(result?.reportId).toBe('c1');
  });

  it('is live while any child is loaded and not past', () => {
    const group = makeGroup({ id: 'g1' });
    const child1 = makeEvent({ id: 'c1', parent: 'g1', isPast: true });
    const child2 = makeEvent({ id: 'c2', parent: 'g1', isLoaded: true });
    const child3 = makeEvent({ id: 'c3', parent: 'g1' });
    const result = resolveSubscriptionTarget(group, [group, child1, child2, child3]);

    expect(result?.isLoaded).toBe(true);
    expect(result?.isPast).toBe(false);
    expect(result?.liveEntry?.id).toBe('c2');
  });

  it('is past only once the last child is past and nothing is loaded', () => {
    const group = makeGroup({ id: 'g1' });
    const child1 = makeEvent({ id: 'c1', parent: 'g1', isPast: true });
    const child2 = makeEvent({ id: 'c2', parent: 'g1', isPast: true });
    const result = resolveSubscriptionTarget(group, [group, child1, child2]);

    expect(result?.isLoaded).toBe(false);
    expect(result?.isPast).toBe(true);
    expect(result?.targetId).toBe('c1');
    expect(result?.liveEntry).toBeNull();
  });
});

describe('groupSubscriptionTargets()', () => {
  /**
   * Resolves a group the same way the view does, so that the tests exercise the real target shape
   * (a resolved group carries type Event, so the helper cannot rely on the entry type)
   */
  function resolveGroup(group: ExtendedEntry<OntimeGroup>, flat: ExtendedEntry<OntimeEntry>[]): CountdownTarget {
    const resolved = resolveSubscriptionTarget(group, flat);
    if (resolved === null) {
      throw new Error('test setup: group has no playable children');
    }
    return resolved;
  }

  it('returns no sections for an empty subscription list', () => {
    expect(groupSubscriptionTargets([])).toEqual([]);
  });

  it('gives each ungrouped event its own section', () => {
    const e1 = makeEvent({ id: 'e1' });
    const e2 = makeEvent({ id: 'e2' });

    expect(groupSubscriptionTargets([e1, e2])).toEqual([
      { group: null, events: [e1] },
      { group: null, events: [e2] },
    ]);
  });

  it('absorbs the children of a subscribed group into its section', () => {
    const group = makeGroup({ id: 'g1' });
    const c1 = makeEvent({ id: 'c1', parent: 'g1' });
    const c2 = makeEvent({ id: 'c2', parent: 'g1' });
    const resolved = resolveGroup(group, [group, c1, c2]);

    expect(groupSubscriptionTargets([resolved, c1, c2])).toEqual([{ group: resolved, events: [c1, c2] }]);
  });

  it('keeps a subscribed group with no subscribed children as an empty section', () => {
    const group = makeGroup({ id: 'g1' });
    const c1 = makeEvent({ id: 'c1', parent: 'g1' });
    const resolved = resolveGroup(group, [group, c1]);

    expect(groupSubscriptionTargets([resolved])).toEqual([{ group: resolved, events: [] }]);
  });

  it('does not absorb an event which belongs to a different group', () => {
    const group1 = makeGroup({ id: 'g1' });
    const c1 = makeEvent({ id: 'c1', parent: 'g1' });
    const group2 = makeGroup({ id: 'g2' });
    const c2 = makeEvent({ id: 'c2', parent: 'g2' });
    const flat = [group1, c1, group2, c2];
    const resolved1 = resolveGroup(group1, flat);
    const resolved2 = resolveGroup(group2, flat);

    expect(groupSubscriptionTargets([resolved1, c1, resolved2, c2])).toEqual([
      { group: resolved1, events: [c1] },
      { group: resolved2, events: [c2] },
    ]);
  });

  it('does not absorb an event whose parent group is not subscribed', () => {
    const group1 = makeGroup({ id: 'g1' });
    const c1 = makeEvent({ id: 'c1', parent: 'g1' });
    const group2 = makeGroup({ id: 'g2' });
    const c2 = makeEvent({ id: 'c2', parent: 'g2' });
    const resolved1 = resolveGroup(group1, [group1, c1, group2, c2]);

    // only the first group is subscribed, so the second group's child stands alone
    expect(groupSubscriptionTargets([resolved1, c1, c2])).toEqual([
      { group: resolved1, events: [c1] },
      { group: null, events: [c2] },
    ]);
  });

  it('closes a section when an ungrouped event follows a group', () => {
    const group = makeGroup({ id: 'g1' });
    const c1 = makeEvent({ id: 'c1', parent: 'g1' });
    const e1 = makeEvent({ id: 'e1' });
    const resolved = resolveGroup(group, [group, c1]);

    expect(groupSubscriptionTargets([resolved, c1, e1])).toEqual([
      { group: resolved, events: [c1] },
      { group: null, events: [e1] },
    ]);
  });
});

describe('makeSubscriptionsUrl()', () => {
  it('adds each subscription as a sub parameter', () => {
    const url = makeSubscriptionsUrl('http://localhost:4001/countdown', ['a', 'b']);
    expect(url.searchParams.getAll('sub')).toStrictEqual(['a', 'b']);
  });

  it('replaces previous subscriptions and keeps the other view settings', () => {
    const url = makeSubscriptionsUrl('http://localhost:4001/countdown?sub=old&hideClock=true&sub=older', ['new']);
    expect(url.searchParams.getAll('sub')).toStrictEqual(['new']);
    expect(url.searchParams.get('hideClock')).toBe('true');
  });

  it('removes all subscriptions when given none', () => {
    const url = makeSubscriptionsUrl('http://localhost:4001/countdown?sub=old', []);
    expect(url.searchParams.has('sub')).toBe(false);
  });
});

describe('getOrderedSubscriptions()', () => {
  it('keeps the rundown order, regardless of the order of subscription', () => {
    const rundown = [makeEvent({ id: 'a' }), makeEvent({ id: 'b' }), makeEvent({ id: 'c' })];
    expect(getOrderedSubscriptions(['c', 'a'], rundown).map((event) => event.id)).toStrictEqual(['a', 'c']);
  });

  it('ignores subscriptions to entries which are no longer in the rundown', () => {
    const rundown = [makeEvent({ id: 'a' })];
    expect(getOrderedSubscriptions(['deleted', 'a'], rundown).map((event) => event.id)).toStrictEqual(['a']);
  });
});

describe('extendEventData()', () => {
  const start = 10 * MILLIS_PER_HOUR;
  const hour = MILLIS_PER_HOUR;
  const report: OntimeReport = {
    a: {
      startedAt: start,
      startedAtDay: 0,
      endedAt: 10.5 * hour,
      endedAtDay: 0,
      scheduledStart: start,
      scheduledDay: 0,
      scheduledDuration: hour,
    },
    last: {
      startedAt: 11 * hour,
      startedAtDay: 0,
      endedAt: 12 * hour,
      endedAtDay: 0,
      scheduledStart: 11 * hour,
      scheduledDay: 0,
      scheduledDuration: hour,
    },
  };
  const extend = (event: CountdownTarget) => extendEventData(event, 0, 0, 0, report);

  it('reports when the event ended, according to the report', () => {
    const event = makeEvent({ id: 'a', timeStart: start, timeEnd: start + hour, duration: hour });
    expect(extend(event).endedAt).toBe(10.5 * hour);
  });

  it('has no end time for events which have not run', () => {
    const event = makeEvent({ id: 'never-played', timeStart: start, timeEnd: start + hour, duration: hour });
    expect(extend(event).endedAt).toBeNull();
  });

  it('reports a group as ended when its last child ended', () => {
    const group = { ...makeEvent({ id: 'group', timeStart: start, duration: hour }), isGroup: true, reportId: 'last' };
    expect(extend(group).endedAt).toBe(12 * hour);
  });

  it('expects an event on time to start and end as scheduled', () => {
    const event = makeEvent({ id: 'a', timeStart: start, timeEnd: start + hour, duration: hour });
    expect(extend(event)).toMatchObject({ expectedStart: start, expectedEnd: start + hour });
  });

  it('moves the end of a loaded count to end event by the time given to it', () => {
    const timeGiven = 5 * MILLIS_PER_MINUTE;
    const countToEnd = { id: 'a', timeStart: start, timeEnd: start + hour, duration: hour, countToEnd: true };
    const extendWithOffset = (event: CountdownTarget) => extendEventData(event, 0, 0, timeGiven, report);

    expect(extendWithOffset(makeEvent({ ...countToEnd, isLoaded: true })).expectedEnd).toBe(start + hour + timeGiven);
    // an event which is not loaded keeps its planned end
    expect(extendWithOffset(makeEvent({ ...countToEnd, isLoaded: false })).expectedEnd).toBe(start + hour);
  });

  it.each([
    ['before midnight', 0, 25 * hour],
    ['after midnight', 1, 1 * hour],
  ])('plans and expects an event of the next day at the same time, %s', (_when, currentDay, time) => {
    const event = makeEvent({ id: 'b', timeStart: hour, duration: hour, delay: 60, dayOffset: 1 });
    const planned = { plannedStart: time + 60, plannedEnd: time + hour + 60 };
    const expected = { expectedStart: time + 60, expectedEnd: time + hour + 60 };
    expect(extendEventData(event, currentDay, 0, 0, report)).toMatchObject({ ...planned, ...expected });
    // a delay does not move a deadline
    const deadline = extendEventData({ ...event, countToEnd: true }, currentDay, 0, 0, report);
    expect(deadline).toMatchObject({ plannedStart: time + 60, plannedEnd: time + hour });
  });

  it('expects a late group to end on time when a gap before its last event absorbs the offset', () => {
    const children = [
      makeEvent({ id: 'a', parent: 'group', timeStart: start, duration: hour }),
      makeEvent({ id: 'last', parent: 'group', timeStart: start + 2 * hour, duration: hour, totalGap: hour }),
    ];
    const group = resolveSubscriptionTarget(makeGroup({ duration: 3 * hour }), children) as CountdownTarget;
    const late = extendEventData(group, 0, 0, 15 * MILLIS_PER_MINUTE, report);
    expect(late.expectedStart).toBe(start + 15 * MILLIS_PER_MINUTE);
    expect(late.expectedEnd).toBe(start + 3 * hour);
  });

  it.each([
    ['is inside the group', 0, 10 * MILLIS_PER_MINUTE],
    ['is absorbed by a gap inside the group', 10 * MILLIS_PER_MINUTE, 0],
  ])('plans a group to end when its last event does, when a delay %s', (_when, firstDelay, lastDelay) => {
    const children = [
      makeEvent({ id: 'a', parent: 'group', timeStart: start, duration: hour, delay: firstDelay }),
      makeEvent({ id: 'last', parent: 'group', timeStart: start + 2 * hour, duration: hour, delay: lastDelay }),
    ];
    const group = resolveSubscriptionTarget(makeGroup({ duration: 3 * hour }), children) as CountdownTarget;
    const end = start + 3 * hour + lastDelay;
    expect(extendEventData(group, 0, 0, 0, report)).toMatchObject({ plannedEnd: end, expectedEnd: end });
  });
});

const { runtime } = vi.hoisted(() => ({ runtime: { isLive: true, current: 1000, clock: 0 } }));

vi.mock('../../common/hooks/useSocket', () => ({
  useCountdownSocket: () => runtime,
}));

vi.mock('../../translation/TranslationProvider', () => ({
  useTranslation: () => ({ getLocalizedString: (key: string) => (key === 'common.minutes' ? 'mins' : key) }),
}));

describe('skipped countdown subscriptions', () => {
  it('keeps skipped events available for selection and saved subscriptions', () => {
    const skipped = makeEvent({ id: 'skipped', skip: true });
    const playable = makeEvent({ id: 'playable' });
    const candidates = getCountdownCandidates([skipped, playable]);
    expect(candidates).toEqual([skipped, playable]);
    expect(getOrderedSubscriptions(['skipped'], candidates)).toEqual([skipped]);
  });

  it('does not offer groups with only skipped children as countdown targets', () => {
    const group = makeGroup({ id: 'group' });
    const skipped = makeEvent({ parent: 'group', skip: true });
    expect(getCountdownCandidates([group, skipped])).toEqual([skipped]);
    expect(resolveSubscriptionTarget(group, [group, skipped])).toBeNull();
  });

  it.each([{ isLoaded: true }, { isPast: true }, {}])(
    'shows skipped status without a timer regardless of runtime state: %j',
    (state) => {
      const event = { ...makeEvent({ skip: true, ...state }), expectedStart: 10000, endedAt: null };
      let display: ReturnType<typeof useSubscriptionDisplayData> | undefined;
      function Status() {
        display = useSubscriptionDisplayData(event);
        return createElement('div', null, display.statusDisplay, display.timeDisplay);
      }
      renderToStaticMarkup(createElement(Status));
      expect(display).toEqual({ status: 'skipped', statusDisplay: 'countdown.skipped', timeDisplay: '' });
    },
  );
});

it('shows the text for minutes as it was written', () => {
  const event = { ...makeEvent({}), expectedStart: 65 * MILLIS_PER_MINUTE, endedAt: null };
  let timeDisplay: string | undefined;
  function Status() {
    timeDisplay = useSubscriptionDisplayData(event).timeDisplay;
    return null;
  }
  renderToStaticMarkup(createElement(Status));
  expect(timeDisplay).toBe('1h5mins ');
});

it('does not show a time for an event which was jumped over', () => {
  const event = { ...makeEvent({ isPast: true }), expectedStart: 0, endedAt: null };
  let display: ReturnType<typeof useSubscriptionDisplayData> | undefined;
  function Status() {
    display = useSubscriptionDisplayData(event);
    return null;
  }
  renderToStaticMarkup(createElement(Status));
  expect(display).toEqual({ status: 'done', statusDisplay: 'timeline.done', timeDisplay: '' });
});

it.each([
  ['sub=a', false],
  ['hidePast=true', true],
  [undefined, true],
])('lets the user choose what to show unless a locked preset has: %s', (preset, canChoose) => {
  const options = getCountdownOptionsFromParams(
    new URLSearchParams(),
    preset ? new URLSearchParams(preset) : undefined,
  );
  expect(options.canChoose).toBe(canChoose);
});

describe('filterCandidates()', () => {
  const group = makeGroup({ id: 'evening', title: 'Evening' });
  const inGroup = makeEvent({ id: 'dj', title: 'DJ set', cue: 'A4', parent: 'evening' });
  const alsoInGroup = makeEvent({ id: 'change', title: 'Changeover', cue: 'CO3', parent: 'evening' });
  const ungrouped = makeEvent({ id: 'end', title: 'Curfew', cue: 'END' });
  const candidates = [group, inGroup, alsoInGroup, ungrouped];
  const search = (query: string) => filterCandidates(candidates, query).map(({ id }) => id);

  it('shows everything without a search', () => {
    expect(search('  ')).toStrictEqual(['evening', 'dj', 'change', 'end']);
  });

  it('finds events by title or cue, along with their group', () => {
    expect(search('dj')).toStrictEqual(['evening', 'dj']);
    expect(search('co3')).toStrictEqual(['evening', 'change']);
    expect(search('curfew')).toStrictEqual(['end']);
  });

  it('shows the events of a group found by its title', () => {
    expect(search('evening')).toStrictEqual(['evening', 'dj', 'change']);
  });

  it('is empty when nothing matches', () => {
    expect(search('nothing')).toStrictEqual([]);
  });
});

describe('getCandidateSections()', () => {
  it('puts events under their group', () => {
    const group = makeGroup({ id: 'evening' });
    const inGroup = makeEvent({ id: 'dj', parent: 'evening' });
    const first = makeEvent({ id: 'first' });
    const last = makeEvent({ id: 'last' });

    expect(getCandidateSections([first, group, inGroup, last])).toStrictEqual([
      { group: null, events: [first] },
      { group, events: [inGroup] },
      { group: null, events: [last] },
    ]);
  });
});

it.each([
  ['a loaded event', { isLoaded: true }, 65, { status: 'loaded', timeDisplay: '1h5mins ' }],
  ['a loaded event which is late', { isLoaded: true }, -5, { status: 'loaded', timeDisplay: '' }],
  ['a past event', { isPast: true }, -5, { status: 'done', timeDisplay: '' }],
  ['an event to come', {}, 65, { status: 'future', timeDisplay: '1h5mins ' }],
])('before the loaded event starts, shows when to expect %s', (_name, patch, minutes, expected) => {
  runtime.isLive = false;
  const event = { ...makeEvent(patch), expectedStart: minutes * MILLIS_PER_MINUTE, endedAt: null };
  let display: ReturnType<typeof useSubscriptionDisplayData> | undefined;
  function Status() {
    display = useSubscriptionDisplayData(event);
    return null;
  }
  renderToStaticMarkup(createElement(Status));
  runtime.isLive = true;
  expect(display).toMatchObject(expected);
});
