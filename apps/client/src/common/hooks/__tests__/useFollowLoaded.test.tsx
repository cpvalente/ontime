// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { useFollowLoaded } from '../useFollowLoaded';

const getTopOffset = () => 0;

let root: Root;
let container: HTMLDivElement;
let followed: ReturnType<typeof useFollowLoaded>;

function Harness({ selectedEventId }: { selectedEventId: string }) {
  followed = useFollowLoaded({ selectedEventId, getTopOffset });
  return (
    <div ref={followed.scrollRef}>
      <div ref={followed.selectedRef} data-testid='loaded' />
    </div>
  );
}

function placeLoadedEventAt(top: number) {
  const loaded = container.querySelector('[data-testid="loaded"]') as HTMLElement;
  vi.spyOn(loaded, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, top, 100, 50));
}

describe('useFollowLoaded()', () => {
  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.useFakeTimers();
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    await act(async () => root.render(<Harness selectedEventId='first' />));
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.restoreAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('pauses when someone scrolls away from the loaded event', async () => {
    placeLoadedEventAt(500);
    followed.handleUserScroll();
    await act(async () => vi.advanceTimersByTime(1000));

    expect(followed.isPaused).toBe(true);
  });

  it('keeps following when the next event loads just after a small scroll', async () => {
    placeLoadedEventAt(20);
    followed.handleUserScroll();
    await act(async () => vi.advanceTimersByTime(900));

    // the list is still on its way to the new event when the check would run
    placeLoadedEventAt(500);
    await act(async () => root.render(<Harness selectedEventId='second' />));
    await act(async () => vi.advanceTimersByTime(200));

    expect(followed.isPaused).toBe(false);
  });
});
