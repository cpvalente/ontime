import express, { Router } from 'express';

import {
  createProject,
  createProjectFromFile,
  currentProjectDownload,
  deleteProject,
  duplicateProject,
  exportCurrentProject,
  exportProject,
  importProject,
  listProjects,
  loadDemo,
  loadProject,
  patchPartialProject,
  projectDownload,
  quickProject,
  readProject,
  renameProject,
} from './db.controller.js';
import { uploadProjectArchive, uploadProjectFile } from './db.middleware.js';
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
// Ontime Cloud reads projects as JSON, here and in /:id/download: the app itself only exports archives
router.get('/', currentProjectDownload);
router.get('/export', exportCurrentProject);
router.post('/import', uploadProjectArchive, importProject);
router.post('/upload', uploadProjectFile, createProjectFromFile);

router.patch('/', validatePatchProject, patchPartialProject);
router.post('/new', validateNewProject, createProject);
router.post('/quick', validateQuickProject, quickProject);

router.get('/all', listProjects);

router.post('/load', validateProjectIdBody, loadProject);
router.post('/demo', loadDemo);

router.get('/:id/download', validateProjectIdParam, projectDownload);
router.get('/:id/export', validateProjectIdParam, exportProject);
router.get('/:id', validateProjectIdParam, readProject);
router.post('/:id/duplicate', validateProjectIdParam, validateNameBody, duplicateProject);
router.put('/:id/rename', validateProjectIdParam, validateNameBody, renameProject);
router.delete('/:id', validateProjectIdParam, deleteProject);
