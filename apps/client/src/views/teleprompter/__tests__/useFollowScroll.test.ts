// @vitest-environment happy-dom
import type { TeleprompterLine, TeleprompterSync } from 'ontime-types';
import { makeTeleprompterLayout } from 'ontime-utils';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useFollowScroll } from '../useFollowScroll';

let now = 0;
vi.mock('../serverClock', () => ({ serverNow: () => now }));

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

describe('useFollowScroll()', () => {
  let root: Root;
  const content = document.createElement('div');
  const rows = document.createElement('div');
  /** the offsets of the rows the transition eases from */
  let offsets: string[] = [];
  rows.getBoundingClientRect = () => {
    offsets.push(rows.style.transform);
    return new DOMRect();
  };

  function Host({ sync }: { sync: TeleprompterSync }) {
    useFollowScroll({
      content,
      rows,
      sync,
      scriptLayout: layout,
      isBehind: false,
      layout,
      rowHeight,
    });
    return null;
  }

  const render = (sync: TeleprompterSync) => act(async () => root.render(createElement(Host, { sync })));
  const contentOffset = () => content.style.transform;
  const frames = (count: number) => act(async () => vi.advanceTimersByTime(count * 16));

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
    });
    offsets = [];
    now = 0;
    root = createRoot(document.createElement('div'));
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('moves the rows to the position', async () => {
    await render(pausedAt(2.5));
    await frames(1);
    expect(contentOffset()).toBe('translate3d(0, -25px, 0)');
  });

  it('follows a new position', async () => {
    await render(pausedAt(2));
    await frames(1);
    await render(pausedAt(4));
    await frames(1);
    expect(contentOffset()).toBe('translate3d(0, -40px, 0)');
  });

  it('follows playback exactly', async () => {
    await render({ revision: 1, playback: 'play', speed: 60, row: 2, until: 19, at: 0 });
    await frames(1);
    // a line a second
    now = 500;
    await frames(1);
    expect(contentOffset()).toBe('translate3d(0, -25px, 0)');
    expect(offsets).toEqual([]);
  });

  it('moves the content at once on a command, however small, and offsets the rows back for the transition to ease', async () => {
    await render(pausedAt(2));
    await frames(1);
    expect(offsets).toEqual([]);

    await render(pausedAt(2.2));
    await frames(1);
    expect(contentOffset()).toBe('translate3d(0, -22px, 0)');
    expect(offsets).toEqual(['translate3d(0, 2px, 0)']);
    expect(rows.style.transform).toBe('');
  });
});
