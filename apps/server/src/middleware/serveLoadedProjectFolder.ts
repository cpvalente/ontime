import express, { type Request, type RequestHandler, type Response } from 'express';

type ServeOptions = {
  /** the file served for a request for a folder, none by default */
  index?: string;
  /** headers added to every file served */
  headers?: Record<string, string>;
  /** answers a request which no file matches */
  onMiss?: (req: Request, res: Response) => void;
};

const sendNotFound = (_req: Request, res: Response) => {
  res.sendStatus(404);
};

/**
 * Serves the files in a folder of the loaded project, chosen per request
 * One static handler is cached, and replaced when another project is loaded
 * It answers every request itself: a file which is not there is never taken from elsewhere
 */
export function serveLoadedProjectFolder(
  getFolder: () => string,
  { index, headers = {}, onMiss = sendNotFound }: ServeOptions = {},
): RequestHandler {
  let cached: { folder: string; serve: RequestHandler } | undefined;

  function getHandler(folder: string): RequestHandler {
    if (cached?.folder !== folder) {
      cached = {
        folder,
        serve: express.static(folder, {
          index: index ?? false,
          dotfiles: 'deny',
          etag: true,
          lastModified: false,
          setHeaders: (res) => res.set({ 'X-Content-Type-Options': 'nosniff', ...headers }),
        }),
      };
    }
    return cached.serve;
  }

  return (req, res, next) => {
    getHandler(getFolder())(req, res, (error?: unknown) => (error ? next(error) : onMiss(req, res)));
  };
}
