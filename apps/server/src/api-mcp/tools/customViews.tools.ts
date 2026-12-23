import { z } from 'zod';

import { CustomViewExistsError } from '../../api-data/custom-views/customViews.errors.js';
import { listCustomViews, uploadCustomView } from '../../api-data/custom-views/customViews.service.js';
import { customViewIndexFilename } from '../../api-data/custom-views/customViews.utils.js';
import { hashedPassword, hashedReadPassword } from '../../api-data/session/session.service.js';
import { ConflictError, InvalidInputError } from '../../middleware/errors.js';
import { READ, WRITE_DESTRUCTIVE, defineTool } from '../mcp.toolkit.js';

/** relative, so it holds behind a router prefix */
const withPath = (slug: string) => ({ slug, path: `external/${slug}/` });

export const customViewTools = [
  defineTool({
    name: 'ontime_list_custom_views',
    description:
      'List the custom views of the loaded project: self contained HTML pages. Each has a path, to append to the address the user opens Ontime at.',
    annotations: READ,
    input: {},
    run: async () => ({ views: (await listCustomViews()).map(({ slug }) => withPath(slug)) }),
  }),
  defineTool({
    name: 'ontime_upload_custom_view',
    description:
      'Add a custom view to the loaded project from a single HTML file, see ontime://views/custom-view-template. Only inline scripts and styles, no iframes. The request is limited to 1 MB, so html up to about 900 kB; a larger file (up to 4 MB) is uploaded by the user in Editor → Settings → Views → Custom views, where they also get the link of the view. Returns its path: when Ontime has a password the view needs the token of that link to connect, so send the user there for it. The page connects with the token of its own link, never write a token into the html.',
    annotations: WRITE_DESTRUCTIVE,
    input: {
      slug: z.string().toLowerCase().describe('Name of the view: lowercase letters, numbers and dashes'),
      html: z.string().describe('The whole index.html, starting with <!doctype html>'),
      replace: z
        .boolean()
        .default(false)
        .describe('Overwrite the view of this name. Only after the user agrees to replace it'),
    },
    onAir: ({ replace }) => (replace ? 'replaces a view which screens may be showing' : null),
    run: async ({ slug, html, replace }) => {
      // a view is readable by anyone with its address, so it must not hold a way in
      if ([hashedPassword, hashedReadPassword].some((token) => token && html.includes(token))) {
        throw new InvalidInputError(
          'html holds an access token. Remove it: the view reads the token from its own link.',
        );
      }

      const buffer = Buffer.from(html, 'utf-8');
      const file = { originalname: customViewIndexFilename, mimetype: 'text/html', size: buffer.length, buffer };
      try {
        await uploadCustomView(slug, file, replace);
      } catch (error) {
        if (!(error instanceof CustomViewExistsError)) throw error;
        throw new ConflictError(
          `${error.message}. Ask the user whether to replace it, and only then call again with replace: true.`,
        );
      }
      return withPath(slug);
    },
  }),
];
