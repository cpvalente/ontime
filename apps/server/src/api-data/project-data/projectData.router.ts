import express from 'express';
import type { Request, Response, Router } from 'express';
import type { ProjectData } from 'ontime-types';

import { postProjectLogo } from '../projects/projects.controller.js';
import { uploadImageFile } from '../projects/projects.middleware.js';
import * as projectDao from './projectData.dao.js';
import { validateProjectData } from './projectData.validation.js';

export const router: Router = express.Router();

router.get('/', (_req: Request, res: Response<ProjectData>) => {
  res.status(200).json(projectDao.getProjectData());
});

router.post(
  '/',
  validateProjectData,
  async (req: Request<unknown, unknown, Partial<ProjectData>>, res: Response<ProjectData>) => {
    const updatedData = await projectDao.editCurrentProjectData(req.body);

    res.status(200).send(updatedData);
  },
);

router.post('/upload', uploadImageFile, postProjectLogo);
