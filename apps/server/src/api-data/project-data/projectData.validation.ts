import { body } from 'express-validator';

import { requestValidationFunction } from '../../middleware/validation.js';
import { isLogoName } from './projectData.parser.js';

export const projectSanitiser = [
  body().notEmpty().withMessage('No object found in request'),
  body('title').optional().isString().trim(),
  body('description').optional().isString().trim(),
  body('url').optional().isString().trim(),
  body('info').optional().isString().trim(),
  // this is not the logo itself but the name of its file, which is empty when there is no logo
  body('logo')
    .optional({ nullable: true })
    .isString()
    .trim()
    .custom((value: string) => value === '' || isLogoName(value))
    .withMessage('Logo must be a file name'),
  body('custom').optional().isArray(),
  body('custom.*.title').optional().isString().trim().notEmpty(),
  body('custom.*.value').optional().isString().trim().notEmpty(),
  body('custom.*.url').optional().isString().trim(),

  requestValidationFunction,
];
