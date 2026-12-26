import { use, useMemo } from 'react';
import { useSearchParams } from 'react-router';

import { PresetContext } from '../context/PresetContext';

/**
 * Exposes the options of a view from the URL, where the ones set by a locked preset win
 * @param getOptions needs a stable reference, eg: a function declared outside the component
 */
export function useOptionsFromParams<T>(
  getOptions: (searchParams: URLSearchParams, defaultValues?: URLSearchParams) => T,
): T {
  const [searchParams] = useSearchParams();
  const maybePreset = use(PresetContext);

  return useMemo(() => {
    const defaultValues = maybePreset ? new URLSearchParams(maybePreset.search) : undefined;
    return getOptions(searchParams, defaultValues);
  }, [getOptions, maybePreset, searchParams]);
}
