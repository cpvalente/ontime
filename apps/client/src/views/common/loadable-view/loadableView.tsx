import { ComponentType, ReactNode, startTransition, useEffect, useState } from 'react';

import Loader from '../loader/Loader';
import { restoreStylesheets } from './stylesheets';

export type LoadableView = ComponentType & {
  /** Loads the code ahead of navigation. A failure is ignored here, navigating tries again */
  preload: () => Promise<void>;
};

interface LoadableViewOptions {
  fallback?: ReactNode;
  /** shows the fallback before the view even if the code is here, for a view which takes a while to render */
  fallbackFirst?: boolean;
}

/**
 * A view whose code loads when it is first needed, used in place of lazy() so that navigation is instant.
 * Navigation is a transition: with lazy() the previous view stays on screen, frozen, until the next one has loaded,
 * and where a Suspense fallback does show, React keeps it for at least 300ms.
 * This shows the fallback straight away and for only as long as needed, or not at all if the code is already here
 */
export function loadableView(
  load: () => Promise<{ default: ComponentType }>,
  { fallback = <Loader />, fallbackFirst = false }: LoadableViewOptions = {},
): LoadableView {
  let loaded: ComponentType | null = null;
  let loading: Promise<ComponentType> | null = null;

  const requestView = async () => {
    await restoreStylesheets();
    loaded = (await load()).default;
    return loaded;
  };

  const loadView = () => {
    loading ??= requestView().catch((error: unknown) => {
      loading = null;
      throw error;
    });
    return loading;
  };

  function View() {
    const [Component, setComponent] = useState(() => (fallbackFirst ? null : loaded));
    const [failure, setFailure] = useState<{ error: unknown } | null>(null);

    // loads the code of a view which is mounted without it, once more if a preload or a stylesheet failed
    useEffect(() => {
      if (Component) return;
      loadView()
        .catch(loadView)
        .then(
          (component) => startTransition(() => setComponent(() => component)),
          (error: unknown) => setFailure({ error }),
        );
    }, [Component]);

    // for the error boundary
    if (failure) throw failure.error;

    return Component ? <Component /> : fallback;
  }

  View.preload = () =>
    loadView().then(
      () => undefined,
      () => undefined,
    );

  return View;
}
