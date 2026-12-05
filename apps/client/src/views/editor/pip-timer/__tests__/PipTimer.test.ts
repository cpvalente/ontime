// @vitest-environment happy-dom
import { TimerType, runtimeStorePlaceholder } from 'ontime-types';
import { MILLIS_PER_HOUR, MILLIS_PER_MINUTE, createEvent, createGroup } from 'ontime-utils';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setMeasuredClockOffset } from '../../../../common/stores/clockStore';
import { runtimeStore } from '../../../../common/stores/runtime';
import { PipTimer } from '../PipTimer';

describe('PipTimer', () => {
  let root: Root;
  let container: HTMLDivElement;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    // the browser is on UTC
    vi.spyOn(Date.prototype, 'getTimezoneOffset').mockReturnValue(0);
    runtimeStore.setState({ ...runtimeStorePlaceholder });
    container = document.createElement('div');
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('shows the synchronised clock in clock mode, not the delayed published one', () => {
    runtimeStore.setState({ clock: 9 * MILLIS_PER_HOUR, eventNow: createEvent({ timerType: TimerType.Clock }) });
    setMeasuredClockOffset(10 * MILLIS_PER_HOUR - performance.now());

    act(() => root.render(createElement(PipTimer, {})));

    expect(container.textContent).toContain('10:00:00');
    expect(container.textContent).not.toContain('09:00:00');
  });

  const showGroup = (swap: boolean) =>
    runtimeStore.setState({
      eventNow: createEvent({ timerType: TimerType.CountDown }),
      timer: { ...runtimeStorePlaceholder.timer, current: 5 * MILLIS_PER_MINUTE },
      groupNow: createGroup({ title: 'Keynotes', timerType: TimerType.CountDown }),
      groupTimer: {
        current: 20 * MILLIS_PER_MINUTE,
        duration: 30 * MILLIS_PER_MINUTE,
        elapsed: 10 * MILLIS_PER_MINUTE,
      },
      message: {
        timer: { text: '', visible: false, blink: false, blackout: false, secondarySource: 'event', swap },
        secondary: '',
      },
    });

  it('shows the group timer in the main spot and the picked event timer on the secondary line', () => {
    showGroup(false);

    act(() => root.render(createElement(PipTimer, {})));

    expect(container.querySelector('.timer')?.textContent).toBe('20:00');
    expect(container.querySelector('.secondary')?.textContent).toBe('5:00');
  });

  it('swaps the group timer with the picked event timer', () => {
    showGroup(true);

    act(() => root.render(createElement(PipTimer, {})));

    expect(container.querySelector('.timer')?.textContent).toBe('5:00');
    expect(container.querySelector('.secondary')?.textContent).toBe('20:00');
  });

  it('indicates blackout without hiding the timer', () => {
    runtimeStore.setState({
      eventNow: createEvent({ timerType: TimerType.CountDown }),
      message: {
        timer: { text: '', visible: false, blink: false, blackout: true, secondarySource: null, swap: false },
        secondary: '',
      },
    });

    act(() => root.render(createElement(PipTimer, {})));

    expect(container.querySelector('.blackout-label')).not.toBeNull();
    expect(container.querySelector('.timer')).not.toBeNull();
  });
});
