// @vitest-environment happy-dom
import { Playback, runtimeStorePlaceholder } from 'ontime-types';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setPlayback } from '../../../../../common/hooks/useSocket';
import { runtimeStore } from '../../../../../common/stores/runtime';
import TrackingPlaybackBar from '../TrackingPlaybackBar';

function press(code: string, key: string, repeat = false) {
  act(() => {
    document.body.dispatchEvent(new KeyboardEvent('keydown', { code, key, repeat, bubbles: true }));
  });
}

describe('TrackingPlaybackBar shortcuts', () => {
  let root: Root | undefined;

  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    // spy on the shared module rather than mocking it, test files share module state
    vi.spyOn(setPlayback, 'startNext').mockImplementation(() => {});
    vi.spyOn(setPlayback, 'stop').mockImplementation(() => {});
    runtimeStore.setState({
      timer: { ...runtimeStorePlaceholder.timer, playback: Playback.Play },
      rundown: { ...runtimeStorePlaceholder.rundown, numEvents: 3, selectedEventIndex: 1 },
    });
    root = createRoot(document.createElement('div'));
    await act(async () => {
      root?.render(<TrackingPlaybackBar />);
    });
  });

  afterEach(async () => {
    await act(async () => root?.unmount());
    root = undefined;
    runtimeStore.setState({ ...runtimeStorePlaceholder });
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('stops playback on Escape', () => {
    press('Escape', 'Escape');

    expect(setPlayback.stop).toHaveBeenCalledOnce();
  });

  it('goes once while Space is held', () => {
    press('Space', ' ');
    press('Space', ' ', true);
    press('Space', ' ', true);

    expect(setPlayback.startNext).toHaveBeenCalledOnce();
  });
});
