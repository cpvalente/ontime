import express, { Router } from 'express';

import { errorHandler } from '../middleware/errorHandler.js';
import { router as assetsRouter } from './assets/assets.router.js';
import { router as automationsRouter } from './automation/automation.router.js';
import { router as customFieldsRouter } from './custom-fields/customFields.router.js';
import { router as customViewsRouter } from './custom-views/customViews.router.js';
import { router as logsRouter } from './logs/logs.router.js';
import { router as projectDataRouter } from './project-data/projectData.router.js';
import { router as projectsRouter } from './projects/projects.router.js';
import { router as reportRouter } from './report/report.router.js';
import { router as rundownsRouter } from './rundown/rundown.router.js';
import { router as sessionRouter } from './session/session.router.js';
import { router as settingsRouter } from './settings/settings.router.js';
import { router as teleprompterRouter } from './teleprompter/teleprompter.router.js';
import { router as urlPresetsRouter } from './url-presets/urlPresets.router.js';
import { router as viewSettingsRouter } from './view-settings/viewSettings.router.js';

export const appRouter: Router = express.Router();

/**
 * The spreadsheet routes pull in large libraries, so they load on first request
 * The first import is kept: in tests a later import resolves in the module graph of the latest server started
 */
let sheetsRouter: Promise<typeof import('./sheets/sheets.router.js')> | undefined;
let excelRouter: Promise<typeof import('./excel/excel.router.js')> | undefined;
const loadSheetsRouter = () => (sheetsRouter ??= import('./sheets/sheets.router.js'));
const loadExcelRouter = () => (excelRouter ??= import('./excel/excel.router.js'));

/** loads the routes which would load on first request, for a test server to bind them to its own modules */
export function loadLazyDataRoutes(): Promise<unknown> {
  return Promise.all([loadSheetsRouter(), loadExcelRouter()]);
}

// read tokens may GET from every router, anything that changes data needs write (see scopedAccess in server.ts)
appRouter.use('/automations', automationsRouter);
appRouter.use('/custom-fields', customFieldsRouter);
appRouter.use('/custom-views', customViewsRouter);
appRouter.use('/project-data', projectDataRouter);
appRouter.use('/projects', projectsRouter);
appRouter.use('/rundowns', rundownsRouter);
appRouter.use('/settings', settingsRouter);
appRouter.use('/sheets', async (req, res, next) => {
  const { router } = await loadSheetsRouter();
  router(req, res, next);
});
appRouter.use('/excel', async (req, res, next) => {
  const { router } = await loadExcelRouter();
  router(req, res, next);
});
appRouter.use('/teleprompter', teleprompterRouter);
appRouter.use('/url-presets', urlPresetsRouter);
appRouter.use('/session', sessionRouter);
appRouter.use('/view-settings', viewSettingsRouter);
appRouter.use('/report', reportRouter);
appRouter.use('/logs', logsRouter);
appRouter.use('/assets', assetsRouter);

// we don't want to redirect to react index when using api routes
appRouter.all('/*splat', (_req, res) => {
  res.status(404).send('Unhandled request');
});

// answers errors thrown by any route above
appRouter.use(errorHandler);
