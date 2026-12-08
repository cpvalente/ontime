import express, { Router } from 'express';

import { paramsWithId } from '../../middleware/validation.js';
import {
  deleteAutomation,
  deleteAutomationTriggers,
  editAutomation,
  getAutomationUsage,
  getAutomationSettings,
  postAutomation,
  postAutomationSettings,
  testOutput,
} from './automation.controller.js';
import { validateAutomation, validateAutomationSettings, validateTestPayload } from './automation.validation.js';

export const router: Router = express.Router();

router.get('/', getAutomationSettings);
router.post('/', validateAutomationSettings, postAutomationSettings);

router.post('/automation', validateAutomation, postAutomation);
router.put('/automation/:id', paramsWithId, validateAutomation, editAutomation);
router.delete('/automation/:id', paramsWithId, deleteAutomation);
router.get('/automation/:id/usage', paramsWithId, getAutomationUsage);
router.delete('/automation/:id/triggers', paramsWithId, deleteAutomationTriggers);

router.post('/test', validateTestPayload, testOutput);
