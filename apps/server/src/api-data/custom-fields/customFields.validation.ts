import { body, param } from 'express-validator';
import { customFieldTypes } from 'ontime-utils';
import { z } from 'zod';

import { requestValidationFunction, validateBody } from '../../middleware/validation.js';

// the service checks the label and options rules, they are shared with the MCP tools
export const validateCustomField = validateBody(
  z.object({
    label: z.string(),
    type: z.enum(customFieldTypes),
    colour: z.string().trim(),
    options: z.array(z.unknown()).optional(),
  }),
);

export const validateEditCustomField = [
  param('key').isString().trim().notEmpty(),
  body('label').optional().isString(),
  body('colour').optional().isString().trim(),
  body('options').optional().isArray(),
  body('renamedOptions').optional().isObject(),
  body('previousOptions').optional().isArray(),
  body('previousOptions.*').isString(),

  requestValidationFunction,
];

export const validateDeleteCustomField = [param('key').isString().notEmpty(), requestValidationFunction];

export const validateReorderCustomFields = validateBody(z.object({ order: z.array(z.string().min(1)) }));
