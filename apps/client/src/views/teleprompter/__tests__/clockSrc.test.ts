import { Playback, runtimeStorePlaceholder } from 'ontime-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { patchRuntime } from '../../../common/stores/runtime';
import { serverNow } from '../clockSrc';

describe('serverNow()', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  });

  afterEach(() => {
    patchRuntime(runtimeStorePlaceholder);
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('goes on when the event runs into overtime while the server is silent', () => {
    const timer = { ...runtimeStorePlaceholder.timer, playback: Playback.Play, current: 2000, elapsed: 0 };
    patchRuntime({ timer, clock: 100_000 });
    vi.advanceTimersByTime(5000);

    expect(serverNow()).toBe(105_000);
  });
});
