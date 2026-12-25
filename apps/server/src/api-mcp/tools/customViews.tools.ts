import { z } from 'zod';

import { CustomViewExistsError } from '../../api-data/custom-views/customViews.errors.js';
import {
  deleteCustomView,
  listCustomViews,
  readCustomView,
  uploadCustomView,
} from '../../api-data/custom-views/customViews.service.js';
import { customViewIndexFilename } from '../../api-data/custom-views/customViews.utils.js';
import { hashedPassword, hashedReadPassword } from '../../api-data/session/session.service.js';
import { ConflictError, InvalidInputError } from '../../middleware/errors.js';
import { READ, WRITE_DESTRUCTIVE, defineTool } from '../mcp.toolkit.js';

/** a page can be larger than an answer, this leaves room for how JSON escapes it */
const pageLength = 20_000;

const existingSlug = z.string().toLowerCase().describe('Name of the view, from ontime_list_custom_views');

/** relative, so it holds behind a router prefix */
const withPath = (slug: string) => ({ slug, path: `external/${slug}/` });

const listWithPaths = async () => ({ views: (await listCustomViews()).map(({ slug }) => withPath(slug)) });

async function saveView(slug: string, html: string, replace: boolean) {
  // a view is readable by anyone with its address, so it must not hold a way in
  if ([hashedPassword, hashedReadPassword].some((token) => token && html.includes(token))) {
    throw new InvalidInputError(
      'html holds an access token. Remove it: the page finds its token in window.ontimeToken.',
    );
  }

  const buffer = Buffer.from(html, 'utf-8');
  const file = { originalname: customViewIndexFilename, mimetype: 'text/html', size: buffer.length, buffer };
  await uploadCustomView(slug, file, replace);
  return withPath(slug);
}

/** @throws {InvalidInputError} the text is not there, or is there more than once */
function applyEdit(html: string, oldText: string, newText: string): string {
  const [before, after, ...others] = html.split(oldText);
  if (after === undefined || others.length > 0) {
    const problem = after === undefined ? 'is not in the page' : `is in the page ${others.length + 1} times`;
    throw new InvalidInputError(
      `Nothing was changed: "${oldText.slice(0, 80)}" ${problem}. Give text which is there once, as ontime_get_custom_view returns it.`,
    );
  }
  return before + newText + after;
}

export const customViewTools = [
  defineTool({
    name: 'ontime_list_custom_views',
    description:
      'List the custom views of the loaded project: self contained HTML pages. Each has a path, to append to the address the user opens Ontime at. The page has the rights of the login which opens it. For a screen without a login, the user copies the link of the view in Editor → Settings → Views → Custom views.',
    annotations: READ,
    input: {},
    run: listWithPaths,
  }),
  defineTool({
    name: 'ontime_get_custom_view',
    description: `Get the html of a custom view. Read it before editing. A long page comes in parts of ${pageLength} characters: while nextOffset is not null, call again with it as offset.`,
    annotations: READ,
    input: {
      slug: existingSlug,
      offset: z.int().min(0).default(0).describe('Where to start, the nextOffset of the previous part'),
    },
    run: async ({ slug, offset }) => {
      const html = await readCustomView(slug);
      const end = offset + pageLength;
      return { ...withPath(slug), html: html.slice(offset, end), nextOffset: end < html.length ? end : null };
    },
  }),
  defineTool({
    name: 'ontime_upload_custom_view',
    description:
      'Add a custom view to the loaded project from a single HTML file. Read ontime://views/custom-view-template and ontime://views/data first. Only inline scripts and styles, no iframes. The request is limited to 1 MB, so html up to about 900 kB; a larger file (up to 4 MB) is uploaded by the user in Editor → Settings → Views → Custom views. To change a view, use ontime_edit_custom_view. Returns the path of the view: give the user its address and ask how it looks. Screens which show a replaced view need a reload.',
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
      try {
        return await saveView(slug, html, replace);
      } catch (error) {
        if (!(error instanceof CustomViewExistsError)) throw error;
        throw new ConflictError(
          `${error.message}. Ask the user whether to replace it, and only then call again with replace: true.`,
        );
      }
    },
  }),
  defineTool({
    name: 'ontime_edit_custom_view',
    description:
      'Change parts of a custom view without sending the whole page. Each edit replaces a text which is in the page exactly once. Edits apply in order, and all of them or none, so send every edit of a view in one call. Screens which show the view need a reload to see the change.',
    annotations: WRITE_DESTRUCTIVE,
    input: {
      slug: existingSlug,
      edits: z
        .array(
          z.strictObject({
            oldText: z.string().min(1).describe('Exact text of the page, with its whitespace'),
            newText: z.string().describe('What goes in its place, empty to remove it'),
          }),
        )
        .min(1),
    },
    onAir: 'changes a view which screens may be showing',
    run: async ({ slug, edits }) => {
      const html = await readCustomView(slug);
      const edited = edits.reduce((page, { oldText, newText }) => applyEdit(page, oldText, newText), html);
      return saveView(slug, edited, true);
    },
  }),
  defineTool({
    name: 'ontime_delete_custom_view',
    description:
      'Delete a custom view of the loaded project, its address stops working. It cannot be undone: only after the user agrees. Returns the remaining views.',
    annotations: WRITE_DESTRUCTIVE,
    input: { slug: existingSlug },
    onAir: 'removes a view which screens may be showing',
    run: async ({ slug }) => {
      // the service ignores a view it does not know
      await readCustomView(slug);
      await deleteCustomView(slug);
      return listWithPaths();
    },
  }),
];
