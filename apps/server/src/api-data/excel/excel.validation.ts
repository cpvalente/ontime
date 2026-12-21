import { param } from 'express-validator';
import { isImportMap } from 'ontime-utils';
import { z } from 'zod';

import {
  requestValidationFunction,
  requestValidationFunctionWithFile,
  validateBody,
} from '../../middleware/validation.js';

export const validateFileExists = [requestValidationFunctionWithFile];

export const validateImportMapOptions = validateBody(
  z.object({ options: z.custom(isImportMap, 'options must be an import map') }),
);

export const validateWorksheetMetadataRequest = validateBody(z.object({ worksheet: z.string().trim().min(1) }));

export const validateRundownExport = [param('rundownId').isString().trim().notEmpty(), requestValidationFunction];
