import express, { Router } from 'express';

import { onlyServerMachine } from '../../middleware/serverMachine.js';
import {
  createProject,
  createProjectFromJson,
  deleteProject,
  duplicateProject,
  exportCurrentProject,
  exportProject,
  importProject,
  listProjects,
  loadDemo,
  loadProject,
  patchCurrentProject,
  quickProject,
  readCurrentProject,
  readProject,
  renameProject,
  showProjectFolder,
} from './projects.controller.js';
import { uploadProjectArchive, uploadProjectJson } from './projects.middleware.js';
import {
  validateNameBody,
  validateNewProject,
  validatePatchProject,
  validateProjectIdParam,
  validateQuickProject,
} from './projects.validation.js';

export const router: Router = express.Router();

// static routes come before the ones with an id, which `current` must not be taken for
router.get('/', listProjects);
router.post('/', validateNewProject, createProject);
router.post('/quick', validateQuickProject, quickProject);
router.post('/demo', loadDemo);
router.post('/import', uploadProjectArchive, importProject);
router.post('/from-json', uploadProjectJson, createProjectFromJson);

// Ontime Cloud reads projects as JSON, here and in /:id: the app itself only exports archives
router.get('/current', readCurrentProject);
router.patch('/current', validatePatchProject, patchCurrentProject);
router.get('/current/export', exportCurrentProject);

router.get('/:id', validateProjectIdParam, readProject);
router.delete('/:id', validateProjectIdParam, deleteProject);
router.post('/:id/load', validateProjectIdParam, loadProject);
router.post('/:id/duplicate', validateProjectIdParam, validateNameBody, duplicateProject);
router.put('/:id/rename', validateProjectIdParam, validateNameBody, renameProject);
router.get('/:id/export', validateProjectIdParam, exportProject);
router.post('/:id/show-folder', onlyServerMachine, validateProjectIdParam, showProjectFolder);
