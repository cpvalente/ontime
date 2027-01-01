import { OntimeView, OntimeViewPresettable, URLPreset } from 'ontime-types';
import { checkRegex, isCustomViewTarget } from 'ontime-utils';
import { Path, resolvePath } from 'react-router';

import { keepNavigationParams } from '../stores/savedViewParams';

export const rundownParam = 'rundown';

// the ids of rundowns repeat between projects
export function getRundownParamValue(projectId: string, rundownId: string): string {
  return `${projectId}.${rundownId}`;
}

/**
 * Validates a preset against defined parameters
 * Used in the context of form validation
 */
export function validateUrlPresetPath(preset: string): { message: string; isValid: boolean } {
  if (preset === '' || preset == null) {
    return { isValid: false, message: 'Path cannot be empty' };
  }

  if (preset.includes('http') || preset.includes('https') || preset.includes('www')) {
    return { isValid: false, message: 'Path should not include http, https, www' };
  }

  if (preset.includes('127.0.0.1') || preset.includes('localhost') || preset.includes('0.0.0.0')) {
    return { isValid: false, message: 'Path should not include hostname' };
  }

  if (preset.includes('editor')) {
    // no editor
    return { isValid: false, message: 'No path to editor page allowed' };
  }

  return { isValid: true, message: 'ok' };
}

/**
 * Checks whether the current location corresponds to a preset and returns the new path if necessary
 */
export function getRouteFromPreset(location: Path, urlPresets: URLPreset[]): string | null {
  const { path: currentURL, isPresetPath } = parseUrlPresetPath(location.pathname);
  // if we're already on a preset path, no need to redirect
  if (isPresetPath) {
    return null;
  }

  // NOTE: verify that this resolves correctly in cloud
  const currentPath = `${location.pathname}${location.search}`.substring(1);
  const locationParams = new URLSearchParams(location.search);
  const token = locationParams.get('token');

  for (const preset of urlPresets) {
    if (!preset.enabled) continue;
    const presetParams = new URLSearchParams(preset.search);
    const isLocked = locationParams.get('n') === '1' || presetParams.get('n') === '1';
    /**
     * If the page is a known alias it would be like
     * /preset/{alias} <- locked to a preset
     * or
     * /{target}?alias={alias}  <- unwrapped preset options
     *
     * we need to compare the saved preset to the current path to see if we need to redirect
     */
    if (preset.alias === currentURL || preset.target === currentURL) {
      const newPath = shouldMaskPresetPath(preset)
        ? generateMaskedPathFromPreset(preset.alias, isLocked, token, locationParams.get(rundownParam))
        : generatePathFromPreset(
            preset.target,
            keepNavigationParams(preset.search, location.search),
            preset.alias,
            isLocked,
            token,
          );
      /**
       * if the current path is equivalent to the new path, we return null
       * this means we will not redirect
       */
      return arePathsEquivalent(currentPath, newPath) ? null : newPath;
    }
  }

  return null;
}

/** Parses an external alias into the lowercase form used by saved presets. */
export function parseUrlPresetAlias(alias: string | null | undefined): string {
  return alias?.toLowerCase() ?? '';
}

/** Parses short or pasted URL paths, which have not been decoded by React Router. */
export function parseUrlPresetPath(pathname: string) {
  const segments = pathname
    .split('?')[0]
    .split('/')
    .filter(Boolean)
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        // Keep malformed escapes unmatched rather than failing to render the view.
        return segment;
      }
    });
  const isPresetPath = parseUrlPresetAlias(segments[0]) === 'preset';
  const path = parseUrlPresetAlias(isPresetPath && segments.length > 1 ? segments[1] : segments.at(-1));
  return { path, isPresetPath };
}

/** The alias of the preset a page is locked to, from a browser path which may include the prefix of a cloud stage */
export function getLockedPresetAlias(pathname: string): string | null {
  const match = pathname.match(/\/preset\/[^/]+\/?$/i);
  return match ? parseUrlPresetPath(match[0]).path : null;
}

/**
 * Handles generating a path and search parameters from a preset
 * This is done when we want to keep the current navigation and unwrap the search params
 */
export function generatePathFromPreset(
  target: Omit<OntimeView, 'editor'>,
  search: string,
  alias: string,
  locked: boolean,
  token: string | null,
): string {
  const path = resolvePath(`${target}?${search}`);
  const searchParams = new URLSearchParams(path.search);

  // save the alias so we have a reference to it being a preset and can update if necessary
  searchParams.set('alias', alias);

  // maintain params from the URL search feature
  if (locked) {
    searchParams.set('n', '1');
  }

  if (token) {
    searchParams.set('token', token);
  }

  // return path concatenated without the leading slash
  return `${path.pathname}?${searchParams}`.substring(1);
}

function generateMaskedPathFromPreset(
  alias: string,
  locked: boolean,
  token: string | null,
  rundown: string | null,
): string {
  const searchParams = new URLSearchParams();

  if (locked) {
    searchParams.set('n', '1');
  }

  if (token) {
    searchParams.set('token', token);
  }

  if (rundown) {
    searchParams.set(rundownParam, rundown);
  }

  const path = `preset/${alias}`;
  const search = searchParams.toString();
  if (!search) {
    return path;
  }

  return `${path}?${search}`;
}

function shouldMaskPresetPath(preset: URLPreset): boolean {
  return preset.target === OntimeView.Cuesheet || isCustomViewTarget(preset.target);
}

/**
 * Utility checks if two paths are equivalent
 * For preset paths, only compares the path (since params are stored in session)
 * For regular paths, compares path and search params (ignoring token)
 */
export function arePathsEquivalent(currentPath: string, newPath: string): boolean {
  const currentUrl = new URL(currentPath, document.location.origin);
  const newUrl = new URL(newPath, document.location.origin);

  if (currentUrl.pathname !== newUrl.pathname) {
    return false;
  }

  // For preset paths, only n and token are meaningful — ignore everything else
  if (currentUrl.pathname.startsWith('/preset/')) {
    return (
      currentUrl.searchParams.get('n') === newUrl.searchParams.get('n') &&
      currentUrl.searchParams.get('token') === newUrl.searchParams.get('token')
    );
  }

  // For regular paths, compare all search params except n and token
  currentUrl.searchParams.delete('token');
  currentUrl.searchParams.delete('n');
  newUrl.searchParams.delete('token');
  newUrl.searchParams.delete('n');

  return currentUrl.searchParams.toString() === newUrl.searchParams.toString();
}

/**
 * Generates a URL preset from a user given alias and URL.
 */
export function generateUrlPresetOptions(alias: string, userUrl: string): URLPreset {
  let sanitisedUrl = userUrl;
  // we need to ensure the URL has a protocol, but it doesnt matter which
  if (!checkRegex.startsWithHttp(userUrl.toLowerCase())) {
    sanitisedUrl = `http://${sanitisedUrl}`;
  }

  const url = new URL(sanitisedUrl);
  const target = parseTarget(url.pathname);

  // presets never store access tokens, the server would drop them on save
  url.searchParams.delete('token');
  // the cuesheet reads its rundown from the address, never from a preset
  if (target === OntimeView.Cuesheet) {
    url.searchParams.delete(rundownParam);
  }

  return {
    alias,
    target,
    search: url.searchParams.toString(),
    enabled: true,
    displayInNav: false,
  };
}

function parseTarget(pathname: string): URLPreset['target'] {
  // a custom view is served at /external/<name>/, its page also by file name
  const viewPath = pathname.replace(/\/index\.html$/, '');
  const { path } = parseUrlPresetPath(viewPath);
  const customViewTarget = `external/${path}`;
  if (viewPath.split('/').filter(Boolean).at(-2) === 'external' && isCustomViewTarget(customViewTarget)) {
    return customViewTarget;
  }

  if (!isPresettableView(path)) {
    throw new Error(`Invalid target view: ${path}`);
  }
  return path;
}

function isPresettableView(view: string): view is OntimeViewPresettable {
  return view !== OntimeView.Editor && Object.values(OntimeView).includes(view as OntimeView);
}
