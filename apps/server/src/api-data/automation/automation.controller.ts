import type { Request, Response } from 'express';
import type { Automation, AutomationId, AutomationSettings, AutomationUsage } from 'ontime-types';
import type { DeepReadonly } from 'ts-essentials';

import { oscServer } from '../../adapters/OscAdapter.js';
import { removeAutomationTriggers } from '../rundown/rundown.service.js';
import * as automationDao from './automation.dao.js';
import { AutomationUsedByEventError } from './automation.errors.js';
import * as automationService from './automation.service.js';

/* handlers receive bodies parsed by the zod validators in automation.validation.ts */

export function getAutomationSettings(_req: Request, res: Response<DeepReadonly<AutomationSettings>>) {
  res.status(200).json(automationDao.getAutomationSettings());
}

export async function postAutomationSettings(req: Request, res: Response<DeepReadonly<AutomationSettings>>) {
  const automationSettings = await automationDao.editAutomationSettings(req.body);
  if (automationSettings.enabledOscIn) {
    oscServer.init(automationSettings.oscPortIn);
  } else {
    oscServer.shutdown();
  }
  res.status(200).send(automationSettings);
}

export async function postAutomation(req: Request, res: Response<Automation>) {
  const newAutomation = await automationDao.addAutomation(req.body);
  res.status(201).send(newAutomation);
}

export async function editAutomation(req: Request, res: Response<Automation>) {
  const newAutomation = await automationDao.editAutomation(req.params.id, req.body);
  res.status(200).send(newAutomation);
}

export function getAllAutomationUsage(_req: Request, res: Response<Record<AutomationId, AutomationUsage>>) {
  res.status(200).json(automationService.getAllAutomationEventUsage());
}

export function getAutomationUsage(req: Request, res: Response<AutomationUsage>) {
  res.status(200).json(automationService.getAutomationEventUsage(req.params.id) ?? []);
}

export async function deleteAutomationTriggers(
  req: Request<{ id: string }, void, unknown, { rundownId?: string }>,
  res: Response<void>,
) {
  const { id } = req.params;
  const { rundownId: target } = req.query;
  const usedIn = (automationService.getAutomationEventUsage(id) ?? []).map(({ rundownId }) => rundownId);
  const rundownIds = target === undefined ? usedIn : usedIn.filter((rundownId) => rundownId === target);
  await removeAutomationTriggers(id, rundownIds);
  res.status(204).send();
}

export async function deleteAutomation(
  req: Request<{ id: string }, void, unknown, { removeFromEvents?: 'true' | 'false' }>,
  res: Response<void>,
) {
  const { id } = req.params;
  const usage = automationService.getAutomationEventUsage(id);
  if (usage && req.query.removeFromEvents === 'true') {
    await removeAutomationTriggers(
      id,
      usage.map(({ rundownId }) => rundownId),
    );
  } else if (usage) {
    const { rundownId, eventCount, title } = usage[0];
    throw new AutomationUsedByEventError(rundownId, title, eventCount);
  }
  await automationDao.deleteAutomation(id);
  res.status(204).send();
}

export function testOutput(req: Request, res: Response<void>) {
  automationService.testOutput(req.body);
  res.status(200).send();
}
