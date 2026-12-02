import express, { Router } from 'express';

import { paramsWithId } from '../../middleware/validation.js';
import {
  deleteAction,
  deleteAutomation,
  deleteAutomationTriggers,
  deleteFilter,
  editAutomation,
  getActionUsage,
  getFilterUsage,
  getAutomationUsage,
  getAutomationSettings,
  postAction,
  postAutomation,
  postAutomationSettings,
  postFilter,
  postInlineAction,
  postInlineFilter,
  putAction,
  putFilter,
  testOutput,
} from './automation.controller.js';
import {
  validateAutomation,
  validateAutomationSettings,
  validateSharedAction,
  validateSharedFilter,
  validateTestPayload,
} from './automation.validation.js';

export const router: Router = express.Router();

router.get('/', getAutomationSettings);
router.post('/', validateAutomationSettings, postAutomationSettings);

router.post('/automation', validateAutomation, postAutomation);
router.put('/automation/:id', paramsWithId, validateAutomation, editAutomation);
router.delete('/automation/:id', paramsWithId, deleteAutomation);
router.get('/automation/:id/usage', paramsWithId, getAutomationUsage);
router.delete('/automation/:id/triggers', paramsWithId, deleteAutomationTriggers);

router.post('/filter', validateSharedFilter, postFilter);
router.put('/filter/:id', paramsWithId, validateSharedFilter, putFilter);
router.delete('/filter/:id', paramsWithId, deleteFilter);
router.get('/filter/:id/usage', paramsWithId, getFilterUsage);
router.post('/filter/:id/inline', paramsWithId, postInlineFilter);

router.post('/action', validateSharedAction, postAction);
router.put('/action/:id', paramsWithId, validateSharedAction, putAction);
router.delete('/action/:id', paramsWithId, deleteAction);
router.get('/action/:id/usage', paramsWithId, getActionUsage);
router.post('/action/:id/inline', paramsWithId, postInlineAction);

router.post('/test', validateTestPayload, testOutput);
