import { body, param } from 'express-validator';
import { parsePhaseThresholds } from 'ontime-utils';

import { requestValidationFunction } from '../../middleware/validation.js';
import { isProjectId } from '../../models/dataModel.js';
import { rundownDefaultsSchema } from '../settings/settings.validation.js';

/**
 * @description Validates request for a new project.
 */
export const validateNewProject = [
  body().notEmpty().withMessage('No object found in request'),
  body('name').optional().isString().trim(),
  body('title').optional().isString().trim(),
  body('description').optional().isString().trim(),
  body('url').optional().isString().trim(),
  body('info').optional().isString().trim(),
  body('logo').optional().isString().trim(),
  body('custom').optional().isArray(),

  requestValidationFunction,
];

/**
 * @description Validates request for a quick project.
 */
export const validateQuickProject = [
  // Project fields
  body('project.title').isString().trim(),

  // Settings fields
  body('settings.timeFormat').optional().isIn(['12', '24']),
  body('settings.language').optional().isString().trim(),

  requestValidationFunction,
];

/**
 * @description Validates request for pathing data in the project.
 */
export const validatePatchProject = [
  body().notEmpty().withMessage('No object found in request'),
  body('rundowns').isObject().optional({ nullable: false }),
  body('project').isObject().optional({ nullable: false }),
  body('settings').isObject().optional({ nullable: false }),
  body('settings.phaseThresholds')
    .optional()
    .custom((input) => parsePhaseThresholds(input) !== null)
    .withMessage('phaseThresholds must hold a warning and a danger threshold')
    .customSanitizer(parsePhaseThresholds),
  body('settings.rundownDefaults')
    .optional()
    .custom((input) => rundownDefaultsSchema.safeParse(input).success)
    .withMessage('rundownDefaults must hold all the rundown defaults'),
  body('viewSettings').isObject().optional({ nullable: false }),
  body('urlPresets').isArray().optional({ nullable: false }),
  body('customFields').isArray().optional({ nullable: false }),
  body('teleprompter').isObject().optional({ nullable: false }),
  body('osc').isObject().optional({ nullable: false }),
  body('http').isObject().optional({ nullable: false }),

  requestValidationFunction,
];

/**
 * @description Validates request with the name of a project in the body.
 */
export const validateNameBody = [
  body('name').isString().trim().isLength({ min: 1, max: 100 }).withMessage('Name must be 1 to 100 characters'),

  requestValidationFunction,
];

/**
 * @description Validates request with a project id in the params.
 */
export const validateProjectIdParam = [
  param('id').custom(isProjectId).withMessage('Not a project id'),

  requestValidationFunction,
];

/**
 * @description Validates request with a project id in the body.
 */
export const validateProjectIdBody = [
  body('id').custom(isProjectId).withMessage('Not a project id'),

  requestValidationFunction,
];
