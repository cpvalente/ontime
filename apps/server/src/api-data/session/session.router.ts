import express from 'express';
import type { Request, Response, Router } from 'express';
import { Access, type GetInfo, type GetUrl, type PortInfo, type SessionStats } from 'ontime-types';

import { portManager } from '../../classes/port-manager/PortManager.js';
import { ConflictError } from '../../middleware/errors.js';
import { onlyServerMachine } from '../../middleware/serverMachine.js';
import * as appState from '../../services/app-state-service/appState.service.js';
import { requestShutdown } from '../../services/host-service/host.service.js';
import * as sessionService from './session.service.js';
import { validateGenerateUrl, validateServerPort, validateWelcomeDialog } from './session.validation.js';

export const router: Router = express.Router();

router.get('/', async (_req: Request, res: Response<SessionStats>) => {
  const stats = await sessionService.getSessionStats();
  res.status(200).send(stats);
});

router.get('/info', (_req: Request, res: Response<GetInfo>) => {
  const info = sessionService.getInfo();
  res.status(200).send(info);
});

router.post('/url', validateGenerateUrl, (req: Request, res: Response<GetUrl>) => {
  const isReadOnly = req.body.access === Access.read;
  if (isReadOnly && !sessionService.hashedReadPassword) {
    throw new ConflictError('A read only link needs a read password');
  }

  const url = sessionService.generateShareUrl(req.body.baseUrl, req.body.path, {
    authenticate: req.body.authenticate,
    lockConfig: req.body.lockConfig,
    lockNav: req.body.lockNav,
    preset: req.body.preset,
    hash: isReadOnly ? sessionService.hashedReadPassword : sessionService.hashedPassword,
  });
  res.status(200).send({ url: url.toString() });
});

router.get('/port', (_req: Request, res: Response<PortInfo>) => {
  const { port, pendingRestart } = portManager.getPort();
  res.status(200).json({ port, pendingRestart });
});

router.post(
  '/port',
  validateServerPort,
  (req: Request<unknown, PortInfo, { serverPort: number }>, res: Response<PortInfo>) => {
    portManager.changePort(req.body.serverPort);
    const { port, pendingRestart } = portManager.getPort();
    res.status(200).json({ port, pendingRestart });
  },
);

router.get('/cloud-warning', (_req: Request, res: Response<{ warning: string | null }>) => {
  res.status(200).json({ warning: sessionService.getCloudWarning() });
});

router.delete('/cloud-warning', (_req: Request, res: Response) => {
  sessionService.clearCloudWarning();
  res.status(204).send();
});

router.post('/shutdown', onlyServerMachine, (_req: Request, res: Response) => {
  // shutting down closes every connection, so the answer goes out first
  res.on('finish', requestShutdown);
  res.status(202).end();
});

router.get('/welcome-dialog', async (_req: Request, res: Response<{ show: boolean }>) => {
  const show = await appState.getShowWelcomeDialog();
  res.status(200).json({ show });
});

router.post(
  '/welcome-dialog',
  validateWelcomeDialog,
  async (req: Request<unknown, { show: boolean }, { show: boolean }>, res: Response<{ show: boolean }>) => {
    const show = await appState.setShowWelcomeDialog(req.body.show);
    res.status(200).json({ show });
  },
);
