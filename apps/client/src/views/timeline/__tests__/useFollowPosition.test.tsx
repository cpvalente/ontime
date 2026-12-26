import { act } from 'react';
import { createRoot } from 'react-dom/client';

import { useFollowPosition } from '../useFollowPosition';

const scrollTo = vi.fn();
let hook: ReturnType<typeof useFollowPosition>;

/** a timeline of 1000px in a screen of 200px */
function Timeline() {
  hook = useFollowPosition({ isEnabled: true, leadingSpace: 50 });
  return null;
}

describe('useFollowPosition()', () => {
  let root: ReturnType<typeof createRoot>;
  let element: HTMLDivElement;

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    root = createRoot(document.createElement('div'));
    await act(async () => root.render(<Timeline />));
    element = { scrollLeft: 0, scrollWidth: 1000, clientWidth: 200, scrollTo } as unknown as HTMLDivElement;
    scrollTo.mockImplementation(({ left }: ScrollToOptions) => {
      element.scrollLeft = left ?? 0;
    });
    hook.scrollRef.current = element;
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
    scrollTo.mockReset();
  });

  it('keeps the running position on screen as it moves', () => {
    act(() => hook.followPosition(300));
    expect(element.scrollLeft).toBe(250);
    act(() => hook.followPosition(310));
    expect(element.scrollLeft).toBe(260);
    act(() => hook.followPosition(1000));
    expect(element.scrollLeft).toBe(800);
  });

  it('stops when someone scrolls away, until asked to follow', () => {
    act(() => hook.followPosition(300));
    element.scrollLeft = 600;
    act(() => hook.handleUserScroll());
    act(() => vi.advanceTimersByTime(2000));
    act(() => hook.followPosition(310));
    expect(hook.isPaused).toBe(true);
    expect(element.scrollLeft).toBe(600);

    act(() => hook.follow());
    expect(hook.isPaused).toBe(false);
    expect(element.scrollLeft).toBe(260);
  });

  it('continues after a small scroll', () => {
    act(() => hook.followPosition(300));
    element.scrollLeft = 270;
    act(() => hook.handleUserScroll());
    act(() => vi.advanceTimersByTime(2000));
    expect(hook.isPaused).toBe(false);
  });

  it('is not paused by a scroll from before following was asked for', () => {
    act(() => hook.followPosition(300));
    element.scrollLeft = 600;
    act(() => hook.handleUserScroll());
    act(() => hook.follow());
    // the scroll is still on its way
    element.scrollLeft = 500;
    act(() => vi.advanceTimersByTime(2000));
    expect(hook.isPaused).toBe(false);
  });
});
