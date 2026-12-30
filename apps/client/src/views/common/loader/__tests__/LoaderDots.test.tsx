// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';

import LoaderDots from '../LoaderDots';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('LoaderDots', () => {
  it('counts the delay from the first of the loaders which replace each other', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const now = vi.spyOn(performance, 'now');
    const container = document.createElement('div');
    const root = createRoot(container);
    const showAt = async (time: number, key: string) => {
      now.mockReturnValue(time);
      await act(async () => root.render(key ? <LoaderDots key={key} /> : null));
      return (container.firstElementChild as HTMLElement | null)?.style.animationDelay;
    };

    expect(await showAt(1000, 'code')).toBe('300ms');
    expect(await showAt(1200, 'data')).toBe('100ms');
    expect(await showAt(1500, 'more')).toBe('-200ms');
    await showAt(2000, '');
    expect(await showAt(5000, 'later')).toBe('300ms');

    await act(async () => root.unmount());
  });
});
