// @vitest-environment happy-dom
import { act } from 'react';
import { type Root, createRoot } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router';

import { viewComponents } from '../../../views/viewComponents';
import { URL_PRESETS } from '../../api/constants';
import { ontimeQueryClient } from '../../queryClient';
import { setClientRedirect } from '../../stores/clientStore';
import { useClientPath } from '../useClientPath';

let root: Root;
let container: HTMLElement;

function Probe() {
  useClientPath();
  return useLocation().pathname;
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  ontimeQueryClient.setQueryData(URL_PRESETS, [{ enabled: true, alias: 'stage', target: 'backstage', search: '' }]);
  container = document.createElement('div');
  root = createRoot(container);
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={['/timer']}>
        <Probe />
      </MemoryRouter>,
    ),
  );
});

afterEach(async () => {
  await act(async () => root.unmount());
  setClientRedirect('');
  ontimeQueryClient.removeQueries({ queryKey: URL_PRESETS });
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('useClientPath()', () => {
  it.each(['/backstage', '/stage'])('stays in the current view until the code for %s is here', async (path) => {
    const code = Promise.withResolvers<void>();
    vi.spyOn(viewComponents.backstage, 'preload').mockReturnValue(code.promise);

    await act(async () => setClientRedirect(path));
    expect(container.textContent).toBe('/timer');

    await act(async () => code.resolve());
    expect(container.textContent).toBe(path);
  });

  it('does not wait forever', async () => {
    vi.useFakeTimers();
    vi.spyOn(viewComponents.backstage, 'preload').mockReturnValue(new Promise(() => undefined));

    await act(async () => setClientRedirect('/backstage'));
    await act(async () => vi.advanceTimersByTimeAsync(5000));

    expect(container.textContent).toBe('/backstage');
  });

  it('follows the last of two redirects', async () => {
    const code = Promise.withResolvers<void>();
    vi.spyOn(viewComponents.backstage, 'preload').mockReturnValue(code.promise);
    vi.spyOn(viewComponents.studio, 'preload').mockResolvedValue();

    await act(async () => setClientRedirect('/backstage'));
    await act(async () => setClientRedirect('/studio'));
    await act(async () => code.resolve());

    expect(container.textContent).toBe('/studio');
  });
});
