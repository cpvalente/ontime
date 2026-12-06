// @vitest-environment happy-dom
import type { TeleprompterLine, TeleprompterSync } from 'ontime-types';
import { makeTeleprompterLayout } from 'ontime-utils';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useUserScroll } from '../useUserScroll';

const rowHeight = 10;
const lines: TeleprompterLine[] = Array.from({ length: 20 }, (_, i) => ({
  kind: 'text',
  text: `line ${i}`,
  start: i * 10,
}));
const layout = makeTeleprompterLayout([{ id: 'a', cue: 'A', title: 'a', lines }]);

const pausedAt = (row: number): TeleprompterSync => ({
  revision: 1,
  playback: 'pause',
  speed: 30,
  row,
  until: row,
  at: 0,
});

describe('useUserScroll()', () => {
  let root: Root;
  const content = document.createElement('div');
  const rows = document.createElement('div');
  /** the offsets of the rows the transition eases from */
  let offsets: string[] = [];
  rows.getBoundingClientRect = () => {
    offsets.push(rows.style.transform);
    return new DOMRect();
  };
  let scroll: ReturnType<typeof useUserScroll>;
  const onScrollStart = vi.fn();
  const onScrollEnd = vi.fn();

  function Host({ sync }: { sync: TeleprompterSync }) {
    scroll = useUserScroll({
      content,
      rows,
      sync,
      clock: () => 0,
      scriptLayout: layout,
      isBehind: false,
      layout,
      rowHeight,
      onScrollStart,
      onScrollEnd,
    });
    return null;
  }

  const render = (sync: TeleprompterSync) => act(async () => root.render(createElement(Host, { sync })));
  const contentOffset = () => content.style.transform;
  const frames = (count: number) => act(async () => vi.advanceTimersByTime(count * 16));

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    onScrollStart.mockClear();
    onScrollEnd.mockClear();
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
    });
    offsets = [];
    root = createRoot(document.createElement('div'));
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('lets the user scroll the rows freely, ignoring the server until they let go', async () => {
    await render(pausedAt(2));
    await frames(1);
    scroll.control.by(1);
    scroll.control.by(1);
    await frames(1);
    expect(contentOffset()).toBe('translate3d(0, -40px, 0)');

    // the server answers with less than the user moved
    await render(pausedAt(3));
    await frames(2);
    expect(contentOffset()).toBe('translate3d(0, -40px, 0)');

    // released, the rows follow the server again
    scroll.control.end();
    await frames(1);
    expect(contentOffset()).toBe('translate3d(0, -30px, 0)');
  });

  it('keeps the rows under the user however far they move them, and eases the rows back once they let go', async () => {
    await render(pausedAt(2));
    await frames(1);
    scroll.control.by(5);
    await frames(1);
    expect(contentOffset()).toBe('translate3d(0, -70px, 0)');
    expect(offsets).toEqual([]);

    scroll.control.end();
    await frames(1);
    expect(contentOffset()).toBe('translate3d(0, -20px, 0)');
    expect(offsets).toEqual(['translate3d(0, -50px, 0)']);
  });

  it('tells when the user starts scrolling and when they let go, once for each scroll', async () => {
    await render(pausedAt(2));
    await frames(1);
    scroll.control.end();
    expect(onScrollEnd).not.toHaveBeenCalled();

    scroll.control.by(1);
    scroll.control.by(1);
    await frames(1);
    expect(onScrollStart).toHaveBeenCalledTimes(1);
    expect(onScrollEnd).not.toHaveBeenCalled();

    scroll.control.end();
    scroll.control.end();
    expect(onScrollEnd).toHaveBeenCalledTimes(1);
  });
});
