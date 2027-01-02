import type { Request, Response } from 'express';
import type { Automation, AutomationId, AutomationSettings, AutomationUsage } from 'ontime-types';
import type { DeepReadonly } from 'ts-essentials';

import { oscServer } from '../../adapters/OscAdapter.js';
import type { IdParams } from '../../middleware/validation.js';
import * as automationDao from './automation.dao.js';
import * as automationService from './automation.service.js';
import type {
  AutomationBody,
  AutomationSettingsBody,
  DeleteAutomationQuery,
  RemoveTriggersQuery,
  TestPayloadBody,
} from './automation.validation.js';

/* handlers receive bodies and queries parsed by the zod validators in automation.validation.ts */

export function getAutomationSettings(_req: Request, res: Response<DeepReadonly<AutomationSettings>>) {
  res.status(200).json(automationDao.getAutomationSettings());
}

export async function postAutomationSettings(
  req: Request<unknown, unknown, AutomationSettingsBody>,
  res: Response<DeepReadonly<AutomationSettings>>,
) {
  const automationSettings = await automationDao.editAutomationSettings(req.body);
  if (automationSettings.enabledOscIn) {
    oscServer.init(automationSettings.oscPortIn);
  } else {
    oscServer.shutdown();
  }
  res.status(200).send(automationSettings);
}

export async function postAutomation(req: Request<unknown, unknown, AutomationBody>, res: Response<Automation>) {
  const newAutomation = await automationDao.addAutomation(req.body);
  res.status(201).send(newAutomation);
}

export async function editAutomation(req: Request<IdParams, unknown, AutomationBody>, res: Response<Automation>) {
  const newAutomation = await automationDao.editAutomation(req.params.id, req.body);
  res.status(200).send(newAutomation);
}

export function getAllAutomationUsage(_req: Request, res: Response<Record<AutomationId, AutomationUsage>>) {
  res.status(200).json(automationService.getAllAutomationEventUsage());
}

export function getAutomationUsage(req: Request<IdParams>, res: Response<AutomationUsage>) {
  res.status(200).json(automationService.getAutomationEventUsage(req.params.id) ?? []);
}

export async function deleteAutomationTriggers(
  req: Request<IdParams, unknown, unknown, RemoveTriggersQuery>,
  res: Response<void>,
) {
  await automationService.deleteAutomationTriggers(req.params.id, req.query.rundownId);
  res.status(204).send();
}

export async function deleteAutomation(
  req: Request<IdParams, unknown, unknown, DeleteAutomationQuery>,
  res: Response<void>,
) {
  await automationService.deleteAutomation(req.params.id, req.query.removeFromEvents === 'true');
  res.status(204).send();
}

export function testOutput(req: Request<unknown, unknown, TestPayloadBody>, res: Response<void>) {
  automationService.testOutput(req.body);
  res.status(200).send();
}
