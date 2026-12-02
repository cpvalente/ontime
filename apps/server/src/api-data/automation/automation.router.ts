import express, { Router } from 'express';

import { paramsWithId } from '../../middleware/validation.js';
import {
  deleteAction,
  deleteAutomation,
  deleteFilter,
  editAutomation,
  getAutomationSettings,
  postAction,
  postAutomation,
  postAutomationSettings,
  postFilter,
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

router.post('/filter', validateSharedFilter, postFilter);
router.put('/filter/:id', paramsWithId, validateSharedFilter, putFilter);
router.delete('/filter/:id', paramsWithId, deleteFilter);

router.post('/action', validateSharedAction, postAction);
router.put('/action/:id', paramsWithId, validateSharedAction, putAction);
router.delete('/action/:id', paramsWithId, deleteAction);

router.post('/test', validateTestPayload, testOutput);
