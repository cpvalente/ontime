import { DatabaseModel, URLPreset } from 'ontime-types';

import { ErrorEmitter } from '../../utils/parserUtils.js';
import { removeTokenFromSearch } from '../../utils/urlToken.js';
import { normaliseUrlPresets } from './urlPresets.utils.js';

/**
 * Parse URL preset portion of a project file
 */
export function parseUrlPresets(data: Partial<DatabaseModel>, emitError?: ErrorEmitter): URLPreset[] {
  if (!data.urlPresets) {
    emitError?.('No data found to import');
    return [];
  }

  const newPresets: URLPreset[] = [];

  for (const preset of data.urlPresets) {
    if (typeof preset.alias !== 'string' || !preset.alias || typeof preset.target !== 'string' || !preset.target) {
      emitError?.(`Invalid URL preset: ${JSON.stringify(preset)}`);
      continue;
    }

    const newPreset: URLPreset = {
      enabled: preset.enabled ?? false,
      alias: preset.alias,
      target: preset.target,
      // presets are readable by everyone, they must not carry access tokens
      search: removeTokenFromSearch(preset.search ?? ''),
      displayInNav: preset.displayInNav ?? false,
      options: preset?.options,
    };
    newPresets.push(newPreset);
  }

  return normaliseUrlPresets(newPresets);
}
