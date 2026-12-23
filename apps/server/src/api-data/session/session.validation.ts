import { Access } from 'ontime-types';
import { z } from 'zod';

import { validateBody } from '../../middleware/validation.js';

export const baseUrlSchema = z
  .string()
  .trim()
  .refine((value) => URL.canParse(value), 'baseUrl must be a full URL, eg: http://192.168.10.1:4001');

export const validateGenerateUrl = validateBody(
  z.object({
    baseUrl: baseUrlSchema,
    path: z.string().trim().min(1),
    authenticate: z.boolean(),
    access: z.enum(Access).optional(),
    lockConfig: z.boolean(),
    lockNav: z.boolean(),
    preset: z.string().trim().min(1).toLowerCase().optional(),
  }),
);

export const validateServerPort = validateBody(z.object({ serverPort: z.number().int().min(1024).max(65535) }));

export const validateWelcomeDialog = validateBody(z.object({ show: z.boolean() }));
