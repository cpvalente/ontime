import { extname } from 'node:path';

import type { RequestHandler } from 'express';

import { serveLoadedProjectFolder } from '../../middleware/serveLoadedProjectFolder.js';
import { getLoadedProjectPaths } from '../../services/project-service/project.service.js';

/** the image types a logo can be, and the only files served as a logo */
const imageExtensions = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg']);

export function isImageFileName(filename: string): boolean {
  return imageExtensions.has(extname(filename).toLowerCase());
}

/** an SVG can carry script, the sandbox stops it running when someone opens the file on our origin */
const logoSecurityHeaders = {
  'Content-Security-Policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'",
  // the same URL is another project's file after a switch, so the browser must check before it reuses a copy
  'Cache-Control': 'no-cache',
};

const serveLogoFiles = serveLoadedProjectFolder(() => getLoadedProjectPaths().assets, {
  headers: logoSecurityHeaders,
});

/**
 * Serves the logos in the assets folder of the loaded project
 * It answers every request itself, a logo which is not there is a 404 and never a file from elsewhere
 */
export const serveProjectLogo: RequestHandler = (req, res, next) => {
  if (!isImageFileName(req.path)) {
    res.sendStatus(404);
    return;
  }
  serveLogoFiles(req, res, next);
};
