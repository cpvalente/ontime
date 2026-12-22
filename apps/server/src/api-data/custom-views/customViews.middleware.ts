import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import type { ErrorResponse } from 'ontime-types';

import { serveLoadedProjectFolder } from '../../middleware/serveLoadedProjectFolder.js';
import { getLoadedProjectPaths } from '../../services/project-service/project.service.js';
import { customViewMaxFileSize } from './customViews.service.js';
import { customViewIndexFilename } from './customViews.utils.js';

const allowedMimeTypes = new Set(['text/html', 'application/xhtml+xml', 'application/octet-stream']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: customViewMaxFileSize,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (allowedMimeTypes.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file type "${file.mimetype}"`));
    }
  },
}).single('indexHtml');

export function uploadCustomViewFile(req: Request, res: Response<ErrorResponse>, next: NextFunction) {
  upload(req, res, (error: unknown) => {
    if (!error) {
      next();
      return;
    }

    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      res.status(413).send({ message: `File size limit (${customViewMaxFileSize / 1_000_000}MB) exceeded` });
      return;
    }

    if (error instanceof multer.MulterError && error.code === 'LIMIT_UNEXPECTED_FILE') {
      res.status(400).send({ message: 'Unexpected upload field. Use "indexHtml"' });
      return;
    }

    if (error instanceof Error) {
      res.status(400).send({ message: error.message });
      return;
    }

    res.status(400).send({ message: 'Could not process upload request' });
  });
}

/**
 * A view is user content on the server's origin
 * The sandbox gives the page an opaque origin: its scripts cannot read cookies, storage or the app.
 * The browser still sends the session cookie with its requests, so in a logged in browser a view has that access.
 * Elsewhere it connects with the token from its own link, see the demo view.
 * allow-forms, allow-popups and allow-modals are not given: the demo does not use them
 */
const viewSecurityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': 'sandbox allow-scripts',
  // the same URL is another project's file after a switch, so the browser must check before it reuses a copy
  'Cache-Control': 'no-cache',
  // a link to a view carries its token, which must not leak to the pages the view links to
  'Referrer-Policy': 'no-referrer',
};

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/** a display left on a view which is gone comes back by itself when the project it needs is loaded again */
function viewNotFoundPage(slug: string): string {
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta http-equiv="refresh" content="5" />
    <title>Custom view not found</title>
    <style>
      html { background: #000; color: #b0b0b0; font-family: system-ui, -apple-system, sans-serif; font-size: 16px; }
      body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; text-align: center; }
      p { margin: 0; padding: 1rem; }
    </style>
  </head>
  <body>
    <p>No custom view "${escapeHtml(slug)}" in the loaded project.</p>
  </body>
</html>
`;
}

/** the name of the view when a request is for its root, /<slug> or /<slug>/ */
function getViewRootSlug(path: string): string | null {
  const match = /^\/([^/]+)\/?$/.exec(path);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

function sendViewMiss(req: Request, res: Response) {
  const slug = getViewRootSlug(req.path);
  if (slug === null) {
    res.sendStatus(404);
    return;
  }
  res.status(404).set(viewSecurityHeaders).type('html').send(viewNotFoundPage(slug));
}

/**
 * Serves the custom views of the loaded project, /external/<slug>/ is <folder>/views/<slug>/index.html
 * It answers every request itself: a view which is not there is a 404 page, and so is the root
 */
export const serveCustomViews = serveLoadedProjectFolder(() => getLoadedProjectPaths().views, {
  index: customViewIndexFilename,
  headers: viewSecurityHeaders,
  onMiss: sendViewMiss,
});
