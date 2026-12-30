// @vitest-environment happy-dom
import * as Sentry from '@sentry/react';
import { act, lazy, Suspense } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, useNavigate, type NavigateFunction } from 'react-router';

import { ontimeQueryClient } from '../../../queryClient';
import { setClientId, setClientRedirect } from '../../../stores/clientStore';
import {
  setConnectionEstablished,
  setConnectionLost,
  setConnectionStale,
  useConnectionStore,
} from '../../../stores/connectionStore';
import ErrorBoundary from '../ErrorBoundary';
import { isLoadError } from '../errorBoundary.utils';

const loadError = new TypeError('Failed to fetch dynamically imported module: http://localhost/assets/Timer.js');
const renderError = new TypeError("Cannot read properties of undefined (reading 'title')");

let root: Root;
let container: HTMLDivElement;
let navigate: NavigateFunction;
let reload: ReturnType<typeof vi.spyOn>;
let captureException: ReturnType<typeof vi.spyOn>;

function Navigator() {
  navigate = useNavigate();
  return null;
}

/** Shows a view whose import fails with the given error */
async function renderFailure(error: Error) {
  const View = lazy(() => Promise.reject(error));
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={['/timer']}>
        <Navigator />
        <ErrorBoundary>
          <Suspense>
            <View />
          </Suspense>
        </ErrorBoundary>
      </MemoryRouter>,
    ),
  );
  expect(container.querySelector('[role=alert]')).not.toBeNull();
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  reload = vi.spyOn(window.location, 'reload').mockImplementation(() => undefined);
  captureException = vi.spyOn(Sentry.getCurrentScope().constructor.prototype, 'captureException');
  useConnectionStore.setState(useConnectionStore.getInitialState());
  setClientId('');
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  useConnectionStore.setState(useConnectionStore.getInitialState());
  setClientId('');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('ErrorBoundary', () => {
  it('offers a button to reload the interface', async () => {
    await renderFailure(renderError);

    const button = container.querySelector('button') as HTMLButtonElement;
    button.focus();
    expect(document.activeElement).toBe(button);
    await act(async () => button.click());

    expect(button.textContent).toBe('Reload');
    expect(reload).toHaveBeenCalledOnce();
  });

  it.each([setConnectionLost, setConnectionStale])(
    'reloads code which failed to load once connected again',
    async (loseConnection) => {
      await renderFailure(loadError);

      await act(async () => loseConnection());
      expect(reload).not.toHaveBeenCalled();

      await act(async () => setConnectionEstablished());
      expect(reload).toHaveBeenCalledOnce();
    },
  );

  it('reloads after an interruption which was too brief to report', async () => {
    setClientId('first');
    await renderFailure(loadError);

    await act(async () => setClientId('second'));

    expect(reload).toHaveBeenCalledOnce();
  });

  it('does not reload in a loop when the file is missing from a connected server', async () => {
    await renderFailure(loadError);

    // the first connection of the page can open after the failure
    await act(async () => {
      setConnectionEstablished();
      setClientId('first');
    });

    expect(reload).not.toHaveBeenCalled();
  });

  it('reloads code which failed to load when the location changes', async () => {
    await renderFailure(loadError);

    await act(async () => navigate('/backstage'));

    expect(reload).toHaveBeenCalledOnce();
  });

  it('follows a remote redirect after code failed to load', async () => {
    // a redirect resolves the presets first
    vi.spyOn(ontimeQueryClient, 'fetchQuery').mockResolvedValue([]);
    await renderFailure(loadError);

    await act(async () => setClientRedirect('/my-view'));

    expect(reload).toHaveBeenCalledOnce();
  });

  it('requests the files again before it reloads, and stays if the server cannot be reached', async () => {
    const link = document.createElement('link');
    link.rel = 'modulepreload';
    link.href = 'http://localhost/assets/Timer.js';
    document.head.append(link);
    const fetchFile = vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValue({});
    vi.stubGlobal('fetch', fetchFile);
    await renderFailure(loadError);

    await act(async () => navigate('/backstage'));
    expect(reload).not.toHaveBeenCalled();

    await act(async () => setConnectionLost());
    await act(async () => setConnectionEstablished());
    expect(fetchFile).toHaveBeenLastCalledWith(link.href);
    expect(reload).toHaveBeenCalledOnce();
    link.remove();
  });

  it('says it is waiting while there is no connection, and otherwise offers to report', async () => {
    await renderFailure(loadError);
    expect(container.textContent).toBe('Could not loadReloadReport');

    await act(async () => setConnectionLost());

    expect(container.textContent).toBe('Waiting for the connectionReload');
  });

  it('does not offer to report from a locked screen', async () => {
    window.history.replaceState(null, '', '?n=1');
    await renderFailure(renderError);
    window.history.replaceState(null, '', window.location.pathname);

    expect(container.textContent).toBe('Something went wrongReload');
  });

  it('reports a render error, and does not retry it', async () => {
    await renderFailure(renderError);

    await act(async () => setConnectionLost());
    await act(async () => setConnectionEstablished());
    await act(async () => navigate('/backstage'));

    expect(reload).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Something went wrong');
    expect(captureException).toHaveBeenCalledOnce();
    expect(captureException.mock.calls[0][0]).toBe(renderError);
  });
});

describe('isLoadError()', () => {
  it.each([
    'Failed to fetch dynamically imported module: http://localhost/Timer.js',
    'error loading dynamically imported module: http://localhost/Timer.js',
    'Importing a module script failed.',
    'Error loading http://localhost/Timer.js (SystemJS https://github.com/systemjs/systemjs/blob/main/docs/errors.md#3)',
    'Unable to preload CSS for /assets/Timer.css',
    'Could not load the styles from http://localhost/Timer.css',
  ])('recognises "%s"', (message) => {
    expect(isLoadError(new Error(message))).toBe(true);
  });
});
