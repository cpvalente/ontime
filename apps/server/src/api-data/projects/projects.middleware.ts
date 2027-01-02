import type { Request, RequestHandler } from 'express';
import multer, { type FileFilterCallback } from 'multer';

import { InvalidInputError } from '../../middleware/errors.js';
import { storage } from '../../middleware/upload.js';
import { maxArchiveSize, maxProjectSize } from '../../services/project-service/project.archive.js';
import { ProjectTooLarge } from '../../services/project-service/project.errors.js';
import { isImageFileName } from '../project-data/projectData.parser.js';

const filterImageFile = (_req: Request, file: Express.Multer.File, cb: FileFilterCallback) => {
  // the mimetype is the client's word, the extension decides what we store and serve
  if (file.mimetype.includes('image') && isImageFileName(file.originalname)) {
    cb(null, true);
  } else {
    cb(new InvalidInputError('Use a PNG, JPG, GIF, WebP or SVG image'));
  }
};

/** Reads one uploaded project into memory, its content says what it is */
function uploadProject(maxSize: number): RequestHandler {
  const upload = multer({
    storage: multer.memoryStorage(),
    defParamCharset: 'utf8',
    limits: { fileSize: maxSize, files: 1 },
  }).single('project');

  return (req, res, next) => {
    upload(req, res, (error: unknown) => {
      const isTooLarge = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE';
      if (isTooLarge) return next(new ProjectTooLarge(maxProjectSize));
      // nothing is written to disk, so what fails here is the request, eg: it is cut short or its field has another name
      next(error ? new InvalidInputError('The upload could not be read', { cause: error }) : undefined);
    });
  };
}

/** for a project exported by Ontime */
export const uploadProjectArchive = uploadProject(maxArchiveSize);

/** for the JSON file of a project */
export const uploadProjectJson = uploadProject(maxProjectSize);

// Build multer uploader for a single image file
export const uploadImageFile = multer({
  storage,
  fileFilter: filterImageFile,
}).single('image');
