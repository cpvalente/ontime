import express, { Router } from 'express';

import {
  createProjectFile,
  currentProjectDownload,
  deleteProjectFile,
  duplicateProjectFile,
  listProjects,
  loadDemo,
  loadProject,
  patchPartialProjectFile,
  postProjectFile,
  projectDownload,
  quickProjectFile,
  readProjectFile,
  renameProjectFile,
} from './db.controller.js';
import { uploadProjectFile } from './db.middleware.js';
import {
  validateNameBody,
  validateNewProject,
  validatePatchProject,
  validateProjectIdBody,
  validateProjectIdParam,
  validateQuickProject,
} from './db.validation.js';

export const router: Router = express.Router();

// static routes come before the ones with an id
router.get('/', currentProjectDownload);
router.post('/upload', uploadProjectFile, postProjectFile);

router.patch('/', validatePatchProject, patchPartialProjectFile);
router.post('/new', validateNameBody, validateNewProject, createProjectFile);
router.post('/quick', validateQuickProject, quickProjectFile);

router.get('/all', listProjects);

router.post('/load', validateProjectIdBody, loadProject);
router.post('/demo', loadDemo);

router.get('/:id/download', validateProjectIdParam, projectDownload);
router.get('/:id', validateProjectIdParam, readProjectFile);
router.post('/:id/duplicate', validateProjectIdParam, validateNameBody, duplicateProjectFile);
router.put('/:id/rename', validateProjectIdParam, validateNameBody, renameProjectFile);
router.delete('/:id', validateProjectIdParam, deleteProjectFile);
