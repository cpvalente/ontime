import type { Request } from 'express';
import multer, { type FileFilterCallback } from 'multer';

import { InvalidInputError } from '../../middleware/errors.js';
import { storage } from '../../middleware/upload.js';
import { isImageFileName } from '../project-data/projectData.middleware.js';

const filterProjectFile = (_req: Request, file: Express.Multer.File, cb: FileFilterCallback) => {
  if (file.mimetype.includes('application/json')) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

const filterImageFile = (_req: Request, file: Express.Multer.File, cb: FileFilterCallback) => {
  // the mimetype is the client's word, the extension decides what we store and serve
  if (file.mimetype.includes('image') && isImageFileName(file.originalname)) {
    cb(null, true);
  } else {
    cb(new InvalidInputError('Use a PNG, JPG, GIF, WebP or SVG image'));
  }
};

// Build multer uploader for a single file
export const uploadProjectFile = multer({
  storage,
  defParamCharset: 'utf8',
  fileFilter: filterProjectFile,
}).single('project');

// Build multer uploader for a single image file
export const uploadImageFile = multer({
  storage,
  fileFilter: filterImageFile,
}).single('image');
