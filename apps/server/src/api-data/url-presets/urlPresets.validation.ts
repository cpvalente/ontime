import { body, param } from 'express-validator';
import { OntimeView } from 'ontime-types';
import { isCustomViewTarget, isValueOfEnum } from 'ontime-utils';

import { requestValidationFunction } from '../../middleware/validation.js';
import { removeTokenFromSearch } from '../../utils/urlToken.js';

const isPresetTarget = (target: string) => isValueOfEnum(OntimeView, target) || isCustomViewTarget(target);

/**
 * validate array of URL preset objects
 */
export const validateNewPreset = [
  body().isObject().withMessage('No data found in request'),
  body('enabled').isBoolean(),
  body('alias').isString().trim().notEmpty().toLowerCase(),
  body('target').isString().trim().notEmpty().custom(isPresetTarget),
  body('search').isString().trim().customSanitizer(removeTokenFromSearch),
  body('displayInNav').isBoolean(),

  // options are currently only provided for cuesheet presets
  body('options').optional().isObject(),
  body('options.*').isString().trim(),

  requestValidationFunction,
];

export const validateUpdatePreset = [
  param('alias').isString().trim().notEmpty().toLowerCase(),
  body().isObject().withMessage('No data found in request'),
  body('enabled').isBoolean(),
  body('alias').isString().trim().notEmpty().toLowerCase(),
  body('target').isString().trim().notEmpty().custom(isPresetTarget),
  body('search').isString().trim().customSanitizer(removeTokenFromSearch),
  body('displayInNav').isBoolean(),

  // options are currently only provided for cuesheet presets
  body('options').optional().isObject(),
  body('options.*').isString().trim(),

  requestValidationFunction,
];

export const validatePresetParam = [
  param('alias').isString().trim().notEmpty().toLowerCase(),
  requestValidationFunction,
];
