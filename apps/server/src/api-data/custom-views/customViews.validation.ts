import { param } from 'express-validator';
import { z } from 'zod';

import { requestValidationFunction, validateQuery } from '../../middleware/validation.js';
import { baseUrlSchema } from '../session/session.validation.js';
import { isValidCustomViewSlug } from './customViews.service.js';

export const validateCustomViewSlugParam = [
  param('slug')
    .isString()
    .trim()
    .notEmpty()
    .customSanitizer((value: string) => value.toLowerCase())
    .custom((value: string) => isValidCustomViewSlug(value))
    .withMessage('Invalid name. Use lowercase letters, numbers, and dashes only.'),

  requestValidationFunction,
];

export const validateViewLink = validateQuery(z.object({ baseUrl: baseUrlSchema }));

export const validateViewUpload = validateQuery(z.object({ replace: z.enum(['true', 'false']).optional() }));
