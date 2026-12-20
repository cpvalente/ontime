// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, createElement } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getLatestVersion } from '../../api/external';
import useAppVersion from '../useAppVersion';

vi.mock('../../api/external', () => ({ getLatestVersion: vi.fn<typeof getLatestVersion>() }));
vi.mock('../../../externals', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../externals')>()),
  isLocalhost: true,
}));

function VersionReader({ checkNow }: { checkNow?: boolean }) {
  useAppVersion({ checkNow });
  return null;
}

describe('useAppVersion', () => {
  let root: Root;
  let queryClient: QueryClient;

  // eg: opening the settings, or opening them on the About panel
  async function mount(checkNow = false) {
    await act(async () => {
      root.render(
        createElement(QueryClientProvider, { client: queryClient }, createElement(VersionReader, { checkNow })),
      );
    });
  }

  async function unmount() {
    await act(async () => root.render(null));
  }

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.mocked(getLatestVersion).mockReset();
    queryClient = new QueryClient();
    root = createRoot(document.createElement('div'));
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });

  it('checks once per session, however often the settings open', async () => {
    vi.mocked(getLatestVersion).mockResolvedValue({ url: '', version: 'v1.0.0' });

    await mount();
    await unmount();
    await mount();

    expect(getLatestVersion).toHaveBeenCalledOnce();
  });

  it('does not repeat a failed check each time the settings open', async () => {
    vi.mocked(getLatestVersion).mockRejectedValue(new Error('rate limited'));

    await mount();
    await unmount();
    await mount();

    expect(getLatestVersion).toHaveBeenCalledOnce();
  });

  it('checks again when the user opens the About panel, also after a failure', async () => {
    vi.mocked(getLatestVersion).mockRejectedValue(new Error('rate limited'));

    await mount();
    await unmount();
    await mount(true);

    expect(getLatestVersion).toHaveBeenCalledTimes(2);
  });
});
