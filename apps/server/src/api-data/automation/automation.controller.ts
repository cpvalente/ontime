import type { Request, Response } from 'express';
import type {
  Automation,
  AutomationSettings,
  AutomationUsage,
  SharedAction,
  SharedFilter,
  SharedItemUsage,
} from 'ontime-types';

import { oscServer } from '../../adapters/OscAdapter.js';
import { getDataProvider } from '../../classes/data-provider/DataProvider.js';
import { removeAutomationTriggers } from '../rundown/rundown.service.js';
import * as automationDao from './automation.dao.js';
import * as automationService from './automation.service.js';
import { countAutomationUsage, findAutomationsUsingAction, findAutomationsUsingFilter } from './automation.utils.js';
import { parseOutput } from './automation.validation.js';

/* handlers receive bodies parsed by the zod validators in automation.validation.ts */

export function getAutomationSettings(_req: Request, res: Response<AutomationSettings>) {
  res.status(200).json(automationDao.getAutomationSettings());
}

export async function postAutomationSettings(req: Request, res: Response<AutomationSettings>) {
  // body payload is a patch object that must contain root properties
  const automationSettings = await automationDao.editAutomationSettings({
    enabledAutomations: req.body.enabledAutomations,
    enabledOscIn: req.body.enabledOscIn,
    oscPortIn: req.body.oscPortIn,
    automations: req.body.automations,
    filters: req.body.filters,
    actions: req.body.actions,
  });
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

export async function postFilter(req: Request, res: Response<SharedFilter>) {
  const filter = await automationDao.addFilter(req.body);
  res.status(201).send(filter);
}

export async function putFilter(req: Request, res: Response<SharedFilter>) {
  const filter = await automationDao.editFilter(req.params.id, req.body);
  res.status(200).send(filter);
}

export function getFilterUsage(req: Request, res: Response<SharedItemUsage>) {
  const { automations } = automationDao.getAutomationSettings();
  res.status(200).json(toSharedItemUsage(findAutomationsUsingFilter(automations, req.params.id)));
}

export async function postInlineFilter(req: Request, res: Response<void>) {
  await automationDao.inlineFilter(req.params.id);
  res.status(204).send();
}

export async function deleteFilter(req: Request, res: Response<void>) {
  await automationDao.deleteFilter(req.params.id);
  res.status(204).send();
}

export async function postAction(req: Request, res: Response<SharedAction>) {
  const action = await automationDao.addAction(req.body);
  res.status(201).send(action);
}

export async function putAction(req: Request, res: Response<SharedAction>) {
  const action = await automationDao.editAction(req.params.id, req.body);
  res.status(200).send(action);
}

export function getActionUsage(req: Request, res: Response<SharedItemUsage>) {
  const { automations } = automationDao.getAutomationSettings();
  res.status(200).json(toSharedItemUsage(findAutomationsUsingAction(automations, req.params.id)));
}

export async function postInlineAction(req: Request, res: Response<void>) {
  await automationDao.inlineAction(req.params.id);
  res.status(204).send();
}

export async function deleteAction(req: Request, res: Response<void>) {
  await automationDao.deleteAction(req.params.id);
  res.status(204).send();
}

export function testOutput(req: Request, res: Response<void>) {
  const payload = req.body;
  const parsed = parseOutput(payload);
  automationService.testOutput(parsed);
  res.status(200).send();
}

function toSharedItemUsage(automations: Automation[]): SharedItemUsage {
  return automations.map(({ id, title }) => ({ automationId: id, title }));
}
