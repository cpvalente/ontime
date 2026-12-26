import { OntimeEvent, SupportedEntry } from 'ontime-types';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

import { ExtendedEntry } from '../../common/utils/rundownMetadata';
import CountdownSubscriptions from './CountdownSubscriptions';

const { state } = vi.hoisted(() => ({
  state: { isLive: false, selectedRef: { current: null as HTMLDivElement | null } },
}));

vi.mock('../../common/hooks/useFollowLoaded', () => ({
  useFollowLoaded: () => ({
    scrollRef: { current: null },
    selectedRef: state.selectedRef,
    isPaused: false,
    handleUserScroll: () => undefined,
    follow: () => undefined,
  }),
}));
vi.mock('../../common/hooks/useSocket', () => ({
  useIsLive: () => state.isLive,
  useSelectedEventId: () => 'loaded',
  useCountdownSocket: () => ({ isLive: state.isLive, current: 1000, clock: 0 }),
  useExpectedScheduleData: () => ({
    offset: 0,
    currentDay: 0,
    scheduleShift: 0,
  }),
}));
vi.mock('../../common/hooks-query/useLoadedRundown', () => ({
  useLoadedRundown: () => ({ data: { entries: {} } }),
}));
vi.mock('../../common/hooks-query/useReport', () => ({ default: () => ({ data: {} }) }));
vi.mock('./countdown.options', () => ({ useCountdownOptions: () => ({ canChoose: false }) }));
vi.mock('../../translation/TranslationProvider', () => ({
  useTranslation: () => ({ getLocalizedString: (key: string) => key }),
}));

const makeEvent = (id: string, patch: Partial<ExtendedEntry<OntimeEvent>>) =>
  ({
    id,
    cue: id,
    type: SupportedEntry.Event,
    title: id,
    colour: '',
    parent: null,
    custom: {},
    timeStart: 0,
    timeEnd: 1000,
    duration: 1000,
    delay: 0,
    dayOffset: 0,
    totalGap: 0,
    overlapPush: 0,
    isLinkedToLoaded: false,
    isLoaded: false,
    isPast: false,
    skip: false,
    ...patch,
  }) as ExtendedEntry<OntimeEvent>;

const events = [makeEvent('past', { isPast: true }), makeEvent('loaded', { isLoaded: true }), makeEvent('next', {})];

describe('CountdownSubscriptions', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // regression: an event which roll waits for was only followed if it had started when it was loaded
  it.each([false, true])('follows the loaded event, also before it starts (live: %s)', async (isLive) => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    state.isLive = isLive;

    const element = document.createElement('div');
    const root = createRoot(element);
    await act(async () => root.render(<CountdownSubscriptions subscribedEvents={events} goToEditMode={vi.fn()} />));

    expect(state.selectedRef.current?.dataset.testid).toBe('loaded');
    expect(state.selectedRef.current?.classList.contains('sub--live')).toBe(isLive);
    expect(element.querySelector('[data-testid=past]')?.classList.contains('sub--done')).toBe(true);
    expect(element.querySelectorAll('.sub--done')).toHaveLength(1);
    await act(async () => root.unmount());
  });
});
