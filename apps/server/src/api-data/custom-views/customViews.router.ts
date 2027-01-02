import express from 'express';
import type { Request, Response, Router } from 'express';
import { type CustomViewsListResponse, type GetUrl, type MessageResponse } from 'ontime-types';

import { uploadCustomViewFile } from './customViews.middleware.js';
import {
  deleteCustomView,
  getCustomViewDownloadPath,
  getCustomViewLink,
  listCustomViews,
  restoreDemoView,
  uploadCustomView,
} from './customViews.service.js';
import { validateCustomViewSlugParam, validateViewLink, validateViewUpload } from './customViews.validation.js';

export const router: Router = express.Router();

router.get('/', async (_req: Request, res: Response<CustomViewsListResponse>) => {
  const views = await listCustomViews();
  res.status(200).send({ views });
});

router.post('/restore-demo', async (_req: Request, res: Response<MessageResponse>) => {
  const view = await restoreDemoView();
  res.status(201).send({ message: `Restored demo view "${view.slug}"` });
});

router.post(
  '/:slug/upload',
  validateCustomViewSlugParam,
  validateViewUpload,
  uploadCustomViewFile,
  async (req: Request, res: Response<MessageResponse>) => {
    const view = await uploadCustomView(req.params.slug, req.file, req.query.replace === 'true');
    res.status(201).send({ message: `Uploaded custom view "${view.slug}"` });
  },
);

router.get('/:slug/link', validateCustomViewSlugParam, validateViewLink, (req: Request, res: Response<GetUrl>) => {
  res.status(200).send({ url: getCustomViewLink(req.params.slug, req.query.baseUrl as string) });
});

router.get('/:slug/download', validateCustomViewSlugParam, async (req: Request, res: Response) => {
  const pathToFile = await getCustomViewDownloadPath(req.params.slug);
  // without a callback, express forwards failures to the error middleware and ignores aborted downloads
  // on linux the data is in a dot folder, which is refused by default
  res.download(pathToFile, `${req.params.slug}-index.html`, { dotfiles: 'allow' });
});

router.delete('/:slug', validateCustomViewSlugParam, async (req: Request, res: Response<never>) => {
  await deleteCustomView(req.params.slug);
  res.status(204).send();
});
