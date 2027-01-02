import express, { Router } from 'express';

import { paramsWithId } from '../../middleware/validation.js';
import {
  deleteAutomation,
  deleteAutomationTriggers,
  editAutomation,
  getAllAutomationUsage,
  getAutomationUsage,
  getAutomationSettings,
  postAutomation,
  postAutomationSettings,
  testOutput,
} from './automation.controller.js';
import {
  validateAutomation,
  validateAutomationSettings,
  validateDeleteAutomation,
  validateRemoveTriggers,
  validateTestPayload,
} from './automation.validation.js';

export const router: Router = express.Router();

router.get('/', getAutomationSettings);
router.post('/', validateAutomationSettings, postAutomationSettings);

router.get('/usage', getAllAutomationUsage);

router.post('/automation', validateAutomation, postAutomation);
router.put('/automation/:id', paramsWithId, validateAutomation, editAutomation);
router.delete('/automation/:id', paramsWithId, validateDeleteAutomation, deleteAutomation);
router.get('/automation/:id/usage', paramsWithId, getAutomationUsage);
router.delete('/automation/:id/triggers', paramsWithId, validateRemoveTriggers, deleteAutomationTriggers);

router.post('/test', validateTestPayload, testOutput);
