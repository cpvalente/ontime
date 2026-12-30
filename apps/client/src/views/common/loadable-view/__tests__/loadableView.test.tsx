// @vitest-environment happy-dom
import { Component, PropsWithChildren, act } from 'react';
import { type Root, createRoot } from 'react-dom/client';

import { loadableView } from '../loadableView';
import { restoreStylesheets } from '../stylesheets';

const View = () => <p>view</p>;

let root: Root;
let container: HTMLElement;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.head.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** lets a preload finish */
const settle = () => new Promise((resolve) => setTimeout(resolve));

const getStylesheet = () => document.head.querySelector('link') as HTMLLinkElement;

/** the browser requests nothing here, so the tests say how each request ends */
function failStylesheet() {
  const link = document.createElement('link');
  link.setAttribute('rel', 'stylesheet');
  document.head.append(link);
  link.dispatchEvent(new Event('error'));
}

/** the failures are shared by every view, so none can be left for the next test */
async function restoreAll() {
  const restored = restoreStylesheets();
  getStylesheet().dispatchEvent(new Event('load'));
  await restored;
}

class Boundary extends Component<PropsWithChildren> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? 'failed' : this.props.children;
  }
}

describe('loadableView()', () => {
  it('shows the fallback until the code is here', async () => {
    const code = Promise.withResolvers<{ default: typeof View }>();
    const Loadable = loadableView(() => code.promise, { fallback: 'loading' });

    await act(async () => root.render(<Loadable />));
    expect(container.textContent).toBe('loading');

    await act(async () => code.resolve({ default: View }));
    expect(container.textContent).toBe('view');
  });

  it('renders a preloaded view without the fallback', async () => {
    const load = vi.fn<() => Promise<{ default: typeof View }>>().mockResolvedValue({ default: View });
    const Fallback = vi.fn(() => null);
    const Loadable = loadableView(load, { fallback: <Fallback /> });

    Loadable.preload();
    await settle();
    await act(async () => root.render(<Loadable />));

    expect(container.textContent).toBe('view');
    expect(Fallback).not.toHaveBeenCalled();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('can show the fallback before a preloaded view', async () => {
    const Fallback = vi.fn(() => null);
    const Loadable = loadableView(() => Promise.resolve({ default: View }), {
      fallback: <Fallback />,
      fallbackFirst: true,
    });

    Loadable.preload();
    await settle();
    await act(async () => root.render(<Loadable />));

    expect(Fallback).toHaveBeenCalled();
    expect(container.textContent).toBe('view');
  });

  it('retries after a failed preload', async () => {
    const load = vi
      .fn<() => Promise<{ default: typeof View }>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue({ default: View });
    const Loadable = loadableView(load, { fallback: 'loading' });

    Loadable.preload();
    await act(async () => root.render(<Loadable />));

    expect(container.textContent).toBe('view');
  });

  describe('when a stylesheet fails to load', () => {
    /** as vite does: the first import requests the stylesheet and fails with it, the next do not wait for it */
    function viewWithStyles() {
      const load = vi.fn(async () => {
        if (load.mock.calls.length > 1) return { default: View };
        failStylesheet();
        throw new Error('Unable to preload CSS for /assets/view.css');
      });
      return loadableView(load, { fallback: 'loading' });
    }

    it('requests it again in the same place, and shows the view once it is here', async () => {
      const Loadable = viewWithStyles();
      Loadable.preload();
      await settle();
      document.head.append(document.createElement('style'));

      await act(async () => root.render(<Loadable />));
      expect(container.textContent).toBe('loading');
      expect(document.head.firstElementChild).toBe(getStylesheet());

      await act(async () => getStylesheet().dispatchEvent(new Event('load')));
      expect(container.textContent).toBe('view');
    });

    it('gives the failure to the error boundary if it fails again, and recovers with the next view', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const Loadable = viewWithStyles();
      const Other = loadableView(() => Promise.resolve({ default: View }), { fallback: 'loading' });

      await act(async () =>
        root.render(
          <Boundary key='first'>
            <Loadable />
          </Boundary>,
        ),
      );
      await act(async () => getStylesheet().dispatchEvent(new Event('error')));
      expect(container.textContent).toBe('failed');

      await act(async () =>
        root.render(
          <Boundary key='second'>
            <Other />
          </Boundary>,
        ),
      );
      expect(container.textContent).toBe('loading');
      await act(async () => getStylesheet().dispatchEvent(new Event('load')));
      expect(container.textContent).toBe('view');
    });

    it('still shows the views which are loaded', async () => {
      const Loaded = loadableView(() => Promise.resolve({ default: View }), {
        fallback: 'loading',
        fallbackFirst: true,
      });
      Loaded.preload();
      await settle();
      failStylesheet();

      await act(async () => root.render(<Loaded />));
      expect(container.textContent).toBe('view');

      await restoreAll();
    });
  });

  it('gives a failed load to the error boundary', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const Loadable = loadableView(() => Promise.reject(new Error('offline')), { fallback: 'loading' });

    await act(async () =>
      root.render(
        <Boundary>
          <Loadable />
        </Boundary>,
      ),
    );

    expect(container.textContent).toBe('failed');
  });
});
