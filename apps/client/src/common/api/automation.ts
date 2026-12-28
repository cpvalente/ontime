import axios from 'axios';
import type {
  Automation,
  AutomationDTO,
  AutomationOutput,
  AutomationSettings,
  AutomationUsage,
  AutomationId,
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
 * HTTP request to edit the automations settings, without the automations
 */
export async function editAutomationSettings(
  automationSettings: Omit<AutomationSettings, 'automations'>,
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
 * It is refused while events use the automation, unless it is also removed from them
 */
export function deleteAutomation(id: string, removeFromEvents: boolean): Promise<void> {
  return axios.delete(`${automationsPath}/automation/${id}`, { params: { removeFromEvents } });
}

/**
 * Counts the events of each rundown that use an automation, automations no event uses are left out
 */
export async function getAllAutomationUsage(options?: RequestOptions): Promise<Record<AutomationId, AutomationUsage>> {
  const res = await axios.get(`${automationsPath}/usage`, { signal: options?.signal });
  return res.data;
}

/**
 * Counts the events of each rundown that use the automation
 */
export async function getAutomationUsage(id: string): Promise<AutomationUsage> {
  const res = await axios.get(`${automationsPath}/automation/${id}/usage`);
  return res.data;
}

/**
 * Removes the automation from the events of a rundown, or of every rundown if none is given, this cannot be undone
 */
export function removeAutomationFromEvents(id: string, rundownId?: string): Promise<void> {
  return axios.delete(`${automationsPath}/automation/${id}/triggers`, { params: { rundownId } });
}

/**
 * HTTP request to test automation output
 * The return is irrelevant as we care for the resolution of the promise
 */
export function testOutput(output: AutomationOutput): Promise<void> {
  return axios.post(`${automationsPath}/test`, output);
}
