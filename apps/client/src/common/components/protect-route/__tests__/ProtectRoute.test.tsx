// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Settings } from 'ontime-types';
import { obfuscate } from 'ontime-utils';
import { act } from 'react';
import { type Root, createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { APP_SETTINGS } from '../../../api/constants';
import { getSettings } from '../../../api/settings';
import { AppContextProvider } from '../../../context/AppContext';
import { ontimePlaceholderSettings } from '../../../models/OntimeSettings';
import ProtectRoute from '../ProtectRoute';

const environment = vi.hoisted(() => ({ isLocalhost: false }));

vi.mock('../../../../externals', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../../externals')>()),
  get isLocalhost() {
    return environment.isLocalhost;
  },
}));
vi.mock('../../../api/settings', () => ({ getSettings: vi.fn(), postSettings: vi.fn() }));
vi.mock('../../../../translation/TranslationProvider', () => ({
  useTranslation: () => ({ getLocalizedString: (key: string) => key }),
}));
vi.mock('../../../../views/common/loader/Loader', () => ({ default: () => 'loading' }));
vi.mock('../../state/EmptyPage', () => ({ default: ({ text }: { text: string }) => text }));

const permissions = [
  { permission: 'editor', pinField: 'editorKey', storageKey: 'ontime-editor-entry' },
  { permission: 'operator', pinField: 'operatorKey', storageKey: 'ontime-operator-entry' },
] as const;

describe.each(permissions)('ProtectRoute for the $permission', ({ permission, pinField, storageKey }) => {
  let container: HTMLDivElement;
  let root: Root;
  let queryClient: QueryClient;
  const onViewRender = vi.fn();

  function View() {
    onViewRender();
    return 'protected view';
  }

  const withPin = (pin: string): Settings => ({ ...ontimePlaceholderSettings, [pinField]: obfuscate(pin) });

  /** lets pending requests settle and their result render */
  const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 0)));

  async function renderRoute() {
    await act(async () =>
      root.render(
        <QueryClientProvider client={queryClient}>
          <AppContextProvider>
            <ProtectRoute permission={permission}>
              <View />
            </ProtectRoute>
          </AppContextProvider>
        </QueryClientProvider>,
      ),
    );
    await settle();
  }

  async function enterPin(pin: string) {
    const input = container.querySelector('input')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, pin);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
  }

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    environment.isLocalhost = false;
    sessionStorage.clear();
    onViewRender.mockClear();
    vi.mocked(getSettings).mockReset();
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    queryClient.clear();
    container.remove();
    sessionStorage.clear();
    vi.unstubAllGlobals();
  });

  it('shows the loader until the settings answer', async () => {
    vi.mocked(getSettings).mockReturnValue(new Promise(() => {}));
    await renderRoute();

    expect(container.textContent).toBe('loading');
    expect(onViewRender).not.toHaveBeenCalled();
  });

  it('opens the view if there is no PIN', async () => {
    vi.mocked(getSettings).mockResolvedValue({ ...ontimePlaceholderSettings });
    await renderRoute();

    expect(container.textContent).toBe('protected view');
  });

  it('never renders the view before the right PIN is entered', async () => {
    vi.mocked(getSettings).mockResolvedValue(withPin('1234'));
    await renderRoute();
    expect(container.querySelector('input')).not.toBeNull();

    await enterPin('0000');
    expect(container.textContent).toContain('Incorrect PIN');
    expect(onViewRender).not.toHaveBeenCalled();

    await enterPin('1234');
    expect(container.textContent).toBe('protected view');
    expect(sessionStorage.getItem(storageKey)).toBe('1234');
  });

  it('opens the view if the PIN was already entered in this tab', async () => {
    sessionStorage.setItem(storageKey, '1234');
    vi.mocked(getSettings).mockResolvedValue(withPin('1234'));
    await renderRoute();

    expect(container.textContent).toBe('protected view');
  });

  it('asks for the PIN again if it changed since it was entered', async () => {
    sessionStorage.setItem(storageKey, '1234');
    vi.mocked(getSettings).mockResolvedValue(withPin('5678'));
    await renderRoute();

    expect(container.querySelector('input')).not.toBeNull();
    expect(onViewRender).not.toHaveBeenCalled();
  });

  it('shows an error if the settings cannot be loaded, even with a PIN in this tab', async () => {
    sessionStorage.setItem(storageKey, '1234');
    vi.mocked(getSettings).mockRejectedValue(new Error('offline'));
    await renderRoute();

    expect(container.textContent).toContain('common.data_error');
    expect(onViewRender).not.toHaveBeenCalled();
  });

  it('keeps an open view if the settings fail to refresh', async () => {
    vi.mocked(getSettings).mockResolvedValueOnce({ ...ontimePlaceholderSettings });
    await renderRoute();
    vi.mocked(getSettings).mockRejectedValueOnce(new Error('offline'));
    await act(async () => queryClient.refetchQueries({ queryKey: APP_SETTINGS }));
    await settle();

    expect(queryClient.getQueryState(APP_SETTINGS)?.status).toBe('error');
    expect(container.textContent).toBe('protected view');
  });

  it('does not wait for the settings on localhost', async () => {
    environment.isLocalhost = true;
    vi.mocked(getSettings).mockReturnValue(new Promise(() => {}));
    await renderRoute();

    expect(container.textContent).toBe('protected view');
  });
});
