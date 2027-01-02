import type { ProjectData } from 'ontime-types';
import { z } from 'zod';

import { validateBody } from '../../middleware/validation.js';
import { isLogoName } from './projectData.parser.js';

const customEntrySchema = z.object({
  title: z.string().trim().min(1, 'Custom data needs a title'),
  value: z.string().trim().min(1, 'Custom data needs a value'),
  url: z.string().trim().default(''),
});

/** The fields sent replace the stored ones */
export const projectDataSchema = z
  .object({
    title: z.string().trim(),
    description: z.string().trim(),
    url: z.string().trim(),
    info: z.string().trim(),
    // this is not the logo itself but the name of its file, which is empty when there is no logo
    logo: z
      .string()
      .trim()
      .refine((value) => value === '' || isLogoName(value), 'Logo must be a file name')
      .nullable(),
    custom: z.array(customEntrySchema),
  })
  .partial() satisfies z.ZodType<Partial<ProjectData>>;

export const validateProjectData = validateBody(projectDataSchema);
