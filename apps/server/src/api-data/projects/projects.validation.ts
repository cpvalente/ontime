import type { DatabaseModel, QuickStartData } from 'ontime-types';
import { z } from 'zod';

import { validateBody, validateParams } from '../../middleware/validation.js';
import { isProjectId } from '../../models/dataModel.js';
import { projectDataSchema } from '../project-data/projectData.validation.js';
import { phaseThresholdsSchema, rundownDefaultsSchema } from '../settings/settings.validation.js';

const nameMessage = 'Name must be 1 to 100 characters';
/** The name of a project, the MCP tools check theirs with it too */
export const projectNameSchema = z.string(nameMessage).trim().min(1, nameMessage).max(100, nameMessage);
const nameSchema = z.object({ name: projectNameSchema });

const projectIdSchema = z.object({ id: z.custom<string>(isProjectId, 'Not a project id') });

const quickProjectSchema = z.object({
  project: z.object({ title: z.string().trim() }),
  settings: z
    .object({ timeFormat: z.enum(['12', '24']), language: z.string().trim() })
    .partial()
    .default({}),
  rundown: z
    .object({ title: z.string().trim().max(64, 'Rundown title must be 64 characters or fewer') })
    .partial()
    .default({}),
}) satisfies z.ZodType<
  Pick<QuickStartData, 'project'> & {
    settings: Partial<QuickStartData['settings']>;
    rundown: Partial<QuickStartData['rundown']>;
  }
>;

/** the parsers check and repair what is in a section, here we only refuse what is not a section */
const section = z.looseObject({});

const patchProjectSchema = z
  .object({
    rundowns: section,
    project: section,
    settings: z.looseObject({
      phaseThresholds: phaseThresholdsSchema.optional(),
      rundownDefaults: rundownDefaultsSchema.optional(),
    }),
    viewSettings: section,
    urlPresets: z.array(z.unknown()),
    customFields: z.array(z.unknown()),
    // replaces the stored section whole, so it has to be complete
    automation: z.object({
      enabledAutomations: z.boolean(),
      enabledOscIn: z.boolean(),
      oscPortIn: z.number(),
      triggers: z.array(z.unknown()),
      automations: section,
    }),
    teleprompter: section,
  } satisfies Partial<Record<keyof DatabaseModel, z.ZodType>>)
  .partial();

/** Validates request for a new project */
export const validateNewProject = validateBody(nameSchema.extend(projectDataSchema.shape));

/** Validates request for a quick project */
export const validateQuickProject = validateBody(quickProjectSchema);

/** Validates request for patching data in the project, sections we do not know are dropped */
export const validatePatchProject = validateBody(patchProjectSchema);

/** Validates request with the name of a project in the body */
export const validateNameBody = validateBody(nameSchema);

/** Validates request with a project id in the params */
export const validateProjectIdParam = validateParams(projectIdSchema);
