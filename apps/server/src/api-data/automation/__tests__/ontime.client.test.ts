import { type Instant, Playback, runtimeStorePlaceholder } from 'ontime-types';

import * as messageService from '../../../services/message-service/message.service.js';
import { runtimeService } from '../../../services/runtime-service/runtime.service.js';
import { makeRuntimeStoreData } from '../../../stores/__mocks__/runtimeStore.mocks.js';
import { eventStore } from '../../../stores/EventStore.js';
import { makeOntimeEvent } from '../../rundown/__mocks__/rundown.mocks.js';
import { toOntimeAction } from '../clients/ontime.client.js';
import { toAutomationState } from '../utils/automation.utils.js';

vi.mock('../../../services/message-service/message.service.js', () => ({
  patch: vi.fn(),
}));

vi.mock('../../../services/runtime-service/runtime.service.js', () => ({
  runtimeService: { startNext: vi.fn(), loadNext: vi.fn() },
}));

describe('toOntimeAction()', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('parses templates in primary message text', () => {
    toOntimeAction(
      {
        type: 'ontime',
        action: 'message-set',
        text: 'Current: {{timer.current}}',
        visible: true,
      },
      toAutomationState({
        ...runtimeStorePlaceholder,
        timer: {
          ...runtimeStorePlaceholder.timer,
          current: 42,
        },
      }),
    );

    expect(messageService.patch).toHaveBeenCalledWith({
      timer: {
        text: 'Current: 42',
        visible: true,
      },
    });
  });

  it('parses templates in secondary message text', () => {
    toOntimeAction(
      {
        type: 'ontime',
        action: 'message-secondary',
        secondarySource: 'secondary',
        text: 'Next: {{eventNext.title}}',
      },
      {
        ...runtimeStorePlaceholder,
        eventNext: {
          id: 'next-event',
          type: 'event',
          cue: '2',
          title: 'Keynote',
          note: '',
          timeStart: 0,
          timeEnd: 0,
          duration: 0,
          timerType: 'count-down',
          colour: '',
          delay: 0,
          isPublic: true,
          skip: false,
          revision: 0,
          custom: {},
        },
      },
    );

    expect(messageService.patch).toHaveBeenCalledWith({
      timer: {
        secondarySource: 'secondary',
      },
      secondary: 'Next: Keynote',
    });
  });

  it('can set secondary message text without changing the secondary source', () => {
    toOntimeAction(
      {
        type: 'ontime',
        action: 'message-secondary',
        text: 'Next: {{eventNext.title}}',
      },
      {
        ...runtimeStorePlaceholder,
        eventNext: {
          id: 'next-event',
          type: 'event',
          cue: '2',
          title: 'Keynote',
          note: '',
          timeStart: 0,
          timeEnd: 0,
          duration: 0,
          timerType: 'count-down',
          colour: '',
          delay: 0,
          isPublic: true,
          skip: false,
          revision: 0,
          custom: {},
        },
      },
    );

    expect(messageService.patch).toHaveBeenCalledWith({
      secondary: 'Next: Keynote',
    });
  });
});

describe('moving on when an event finishes', () => {
  const store = makeRuntimeStoreData({
    eventNow: makeOntimeEvent({ id: 'finished' }),
    timer: { ...runtimeStorePlaceholder.timer, playback: Playback.Play },
  });
  const startNext = (finishedAt?: number) =>
    toOntimeAction({ type: 'ontime', action: 'playback-next' }, toAutomationState(store), finishedAt as Instant);

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(1000);
    eventStore.init(store);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts the next event at the instant this one ends, not when it was detected', () => {
    startNext(1010);
    vi.advanceTimersByTime(9);
    expect(runtimeService.startNext).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(runtimeService.startNext).toHaveBeenCalledExactlyOnceWith(1010);
  });

  it('starts the next event now if this one ended long ago, as after the system slept', () => {
    vi.setSystemTime(3_601_000);
    startNext(1000);
    vi.advanceTimersByTime(0);

    expect(runtimeService.startNext).toHaveBeenCalledExactlyOnceWith(3_601_000);
  });

  it.each([
    ['stopped', { eventNow: null, timer: { ...store.timer, playback: Playback.Stop } }],
    ['went to another event', { eventNow: makeOntimeEvent({ id: 'another' }) }],
  ])('leaves playback alone if it %s before the end', (_change, patch) => {
    startNext(1010);
    eventStore.init(makeRuntimeStoreData({ ...store, ...patch }));
    vi.advanceTimersByTime(10);

    expect(runtimeService.startNext).not.toHaveBeenCalled();
  });

  it('loads the next event', () => {
    toOntimeAction({ type: 'ontime', action: 'playback-load-next' }, toAutomationState(store), 1010 as Instant);
    vi.advanceTimersByTime(0);

    expect(runtimeService.loadNext).toHaveBeenCalledOnce();
  });

  it('starts the next event at once on any other cycle', () => {
    startNext();

    expect(runtimeService.startNext).toHaveBeenCalledOnce();
  });
});
