import { OntimeView, type URLPreset } from 'ontime-types';
import { isCustomViewTarget, regex } from 'ontime-utils';
import { z } from 'zod';

import { addUrlPreset, editUrlPreset, getUrlPresets } from '../../api-data/url-presets/urlPresets.dao.js';
import { UrlPresetNotFoundError } from '../../api-data/url-presets/urlPresets.errors.js';
import { InvalidInputError } from '../../middleware/errors.js';
import { removeTokenFromSearch } from '../../utils/urlToken.js';
import { READ, WRITE, WRITE_DESTRUCTIVE, defineTool } from '../mcp.toolkit.js';

/** the editor cannot be a preset, and a cuesheet preset needs permissions which the user gives in the editor */
const targetSchema = z
  .union([z.enum(OntimeView).exclude(['Editor', 'Cuesheet']), z.string().refine(isCustomViewTarget)], {
    error: 'target must be one of the views, or external/<slug>',
  })
  .describe(
    'The view the preset opens. For a custom view external/<slug>, with its slug from ontime_list_custom_views',
  );
const searchSchema = z
  .string()
  .describe('Query string of view settings, without the leading ?, eg "hideclock=true". Never a token');
const enabledSchema = z.boolean().describe('A disabled preset does not open');
const displayInNavSchema = z.boolean().describe('List the preset in the navigation menu of the views');
/** aliases are stored in lowercase, as the HTTP routes do */
const aliasSchema = z.string().trim().toLowerCase();
const existingAlias = aliasSchema.describe('Alias of the preset, from ontime_list_url_presets');

/**
 * Presets are readable by everyone, so they must not carry an access token
 * @throws {InvalidInputError}
 */
function parseSearch(search: string): string {
  // an agent may paste a whole address, a ? further on belongs to a value
  const query = search.trim().replace(/^[^?=&]*\?/, '');
  if (removeTokenFromSearch(query) !== query) {
    throw new InvalidInputError(
      'search must not carry a token: presets are readable by everyone. Remove token= and call again.',
    );
  }
  return query;
}

function findPreset(alias: string): URLPreset {
  const preset = getUrlPresets().find((preset) => preset.alias === alias);
  if (!preset) throw new UrlPresetNotFoundError(alias);
  return preset;
}

/** relative, so it holds behind a router prefix */
const withPath = (preset: URLPreset) => ({ ...preset, path: `preset/${encodeURIComponent(preset.alias)}` });

export const urlPresetTools = [
  defineTool({
    name: 'ontime_list_url_presets',
    description:
      'List the URL presets: saved views with their settings. Each has a path, to append to the address the user opens Ontime at. preset/<alias> opens the preset with its settings locked.',
    annotations: READ,
    input: {},
    run: () => ({ presets: getUrlPresets().map(withPath) }),
  }),
  defineTool({
    name: 'ontime_create_url_preset',
    description:
      'Create a URL preset, a short address for a view with its settings. Returns the preset with its path, to append to the address the user opens Ontime at. A cuesheet preset needs permissions, the user creates it in Editor → Settings → Sharing.',
    annotations: WRITE,
    input: {
      alias: aliasSchema
        .min(1)
        .regex(regex.isUrlSafe, 'alias can only contain letters, numbers, _ and -')
        .describe('Name in the address: letters, numbers, _ and -. Stored lowercase'),
      target: targetSchema,
      search: searchSchema.default(''),
      enabled: enabledSchema.default(true),
      displayInNav: displayInNavSchema.default(false),
    },
    onAir: null,
    run: async ({ search, ...fields }) => {
      const preset = { ...fields, search: parseSearch(search) } as URLPreset;
      await addUrlPreset(preset);
      return withPath(preset);
    },
  }),
  defineTool({
    name: 'ontime_update_url_preset',
    description:
      'Change a URL preset. Only the given fields change. The alias cannot change: create a new preset instead. To retire a preset disable it, the user deletes it in Editor → Settings → Sharing. Returns the preset with its path.',
    annotations: WRITE_DESTRUCTIVE,
    input: {
      alias: existingAlias,
      target: targetSchema.optional(),
      search: searchSchema.optional(),
      enabled: enabledSchema.optional(),
      displayInNav: displayInNavSchema.optional(),
    },
    onAir: 'changes a preset which screens may be showing',
    run: async ({ alias, search, ...fields }) => {
      const preset = { ...findPreset(alias), ...fields } as URLPreset;
      if (search !== undefined) preset.search = parseSearch(search);
      await editUrlPreset(alias, preset);
      return withPath(preset);
    },
  }),
];
