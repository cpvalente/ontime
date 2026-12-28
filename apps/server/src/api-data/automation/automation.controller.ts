import type { Request, Response } from 'express';
import type { Automation, AutomationSettings, AutomationUsage } from 'ontime-types';
import type { DeepReadonly } from 'ts-essentials';

import { oscServer } from '../../adapters/OscAdapter.js';
import { getDataProvider } from '../../classes/data-provider/DataProvider.js';
import { removeAutomationTriggers } from '../rundown/rundown.service.js';
import * as automationDao from './automation.dao.js';
import * as automationService from './automation.service.js';
import { countAutomationUsage } from './utils/automation.utils.js';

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

export function getAutomationUsage(req: Request, res: Response<AutomationUsage>) {
  res.status(200).json(countAutomationUsage(getDataProvider().getProjectRundowns(), req.params.id));
}

export async function deleteAutomationTriggers(req: Request, res: Response<void>) {
  await removeAutomationTriggers(req.params.id);
  res.status(204).send();
}

export async function deleteAutomation(req: Request, res: Response<void>) {
  const projectRundowns = getDataProvider().getProjectRundowns();
  await automationDao.deleteAutomation(projectRundowns, req.params.id);
  res.status(204).send();
}

export function testOutput(req: Request, res: Response<void>) {
  automationService.testOutput(req.body);
  res.status(200).send();
}
