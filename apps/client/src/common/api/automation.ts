import axios from 'axios';
import type {
  Automation,
  AutomationDTO,
  AutomationOutput,
  AutomationSettings,
  AutomationUsage,
  SharedItemUsage,
  SharedAction,
  SharedActionDTO,
  SharedFilter,
  SharedFilterDTO,
} from 'ontime-types';

import { apiEntryUrl } from './constants';
import type { RequestOptions } from './requestOptions';

const automationsPath = `${apiEntryUrl}/automations`;

/**
 * HTTP request to get the automations settings
 */
export async function getAutomationSettings(options?: RequestOptions): Promise<AutomationSettings> {
  const res = await axios.get(automationsPath, { signal: options?.signal });
  return res.data;
}

/**
 * HTTP request to edit the automations settings
 */
export async function editAutomationSettings(
  automationSettings: Partial<AutomationSettings>,
): Promise<AutomationSettings> {
  const res = await axios.post(automationsPath, automationSettings);
  return res.data;
}

/**
 * HTTP request to create a new automation
 */
export async function addAutomation(automation: AutomationDTO): Promise<Automation> {
  const res = await axios.post(`${automationsPath}/automation`, automation);
  return res.data;
}

/**
 * HTTP request to update a automation
 */
export async function editAutomation(id: string, automation: Automation): Promise<Automation> {
  const res = await axios.put(`${automationsPath}/automation/${id}`, automation);
  return res.data;
}

/**
 * HTTP request to delete a automation
 */
export function deleteAutomation(id: string): Promise<void> {
  return axios.delete(`${automationsPath}/automation/${id}`);
}

/**
 * Counts the events of each rundown that use the automation
 */
export async function getAutomationUsage(id: string): Promise<AutomationUsage> {
  const res = await axios.get(`${automationsPath}/automation/${id}/usage`);
  return res.data;
}

/**
 * Removes the automation from the events of every rundown, this cannot be undone
 */
export function removeAutomationFromAllEvents(id: string): Promise<void> {
  return axios.delete(`${automationsPath}/automation/${id}/triggers`);
}

/**
 * HTTP request to create a shared filter
 */
export async function addFilter(filter: SharedFilterDTO): Promise<SharedFilter> {
  const res = await axios.post(`${automationsPath}/filter`, filter);
  return res.data;
}

/**
 * HTTP request to update a shared filter
 */
export async function editFilter(id: string, filter: SharedFilterDTO): Promise<SharedFilter> {
  const res = await axios.put(`${automationsPath}/filter/${id}`, filter);
  return res.data;
}

/**
 * HTTP request to delete a shared filter, refused while an automation uses it
 */
export function deleteFilter(id: string): Promise<void> {
  return axios.delete(`${automationsPath}/filter/${id}`);
}

/**
 * Lists the automations which use a shared filter
 */
export async function getFilterUsage(id: string): Promise<SharedItemUsage> {
  const res = await axios.get(`${automationsPath}/filter/${id}/usage`);
  return res.data;
}

/**
 * Gives every automation using a shared filter its own copy of it
 */
export function inlineFilter(id: string): Promise<void> {
  return axios.post(`${automationsPath}/filter/${id}/inline`);
}

/**
 * HTTP request to create a shared action
 */
export async function addAction(action: SharedActionDTO): Promise<SharedAction> {
  const res = await axios.post(`${automationsPath}/action`, action);
  return res.data;
}

/**
 * HTTP request to update a shared action
 */
export async function editAction(id: string, action: SharedActionDTO): Promise<SharedAction> {
  const res = await axios.put(`${automationsPath}/action/${id}`, action);
  return res.data;
}

/**
 * HTTP request to delete a shared action, refused while an automation uses it
 */
export function deleteAction(id: string): Promise<void> {
  return axios.delete(`${automationsPath}/action/${id}`);
}

/**
 * Lists the automations which use a shared action
 */
export async function getActionUsage(id: string): Promise<SharedItemUsage> {
  const res = await axios.get(`${automationsPath}/action/${id}/usage`);
  return res.data;
}

/**
 * Gives every automation using a shared action its own copy of it
 */
export function inlineAction(id: string): Promise<void> {
  return axios.post(`${automationsPath}/action/${id}/inline`);
}

/**
 * HTTP request to test automation output
 * The return is irrelevant as we care for the resolution of the promise
 */
export function testOutput(output: AutomationOutput): Promise<void> {
  return axios.post(`${automationsPath}/test`, output);
}
