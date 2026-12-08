import {
  type Automation,
  type AutomationDTO,
  type AutomationSettings,
  type NormalisedAutomation,
  type ProjectRundowns,
  RefetchKey,
} from 'ontime-types';
import { generateId } from 'ontime-utils';

import { getDataProvider } from '../../classes/data-provider/DataProvider.js';
import { notifyChange } from '../../services/change-service/change.service.js';
import { AutomationNotFoundError, AutomationUsedByEventError } from './automation.errors.js';
import { type TriggerIndex, buildTriggerIndex, isAutomationUsed } from './automation.utils.js';

/**
 * Gets a copy of the stored automation settings
 */
export function getAutomationSettings(): AutomationSettings {
  return getDataProvider().getAutomation();
}

/**
 * Gets the enabled status of the automations
 */
export function getAutomationsEnabled(): boolean {
  return getAutomationSettings().enabledAutomations;
}

/**
 * Gets a copy of the stored automations
 */
export function getAutomations(): NormalisedAutomation {
  return getAutomationSettings().automations;
}

/** the settings the trigger index was built from */
let indexedSettings: AutomationSettings | null = null;
let triggerIndex: TriggerIndex = new Map();

/**
 * Gets the automations to check for each lifecycle
 * Every write, and every project load, replaces the stored settings object, which rebuilds the index on the next read
 */
export function getTriggerIndex(): TriggerIndex {
  const settings = getAutomationSettings();
  if (settings !== indexedSettings) {
    triggerIndex = buildTriggerIndex(settings.automations);
    indexedSettings = settings;
  }
  return triggerIndex;
}

/**
 * Patches the automation settings object
 */
export async function editAutomationSettings(settings: Partial<AutomationSettings>): Promise<AutomationSettings> {
  await saveChanges(settings);
  return getAutomationSettings();
}

/**
 * Deletes all project automations
 */
export async function deleteAll() {
  await saveChanges({ automations: {} });
}

/**
 * Adds a validated automation to the store
 */
export async function addAutomation(newAutomation: AutomationDTO): Promise<Automation> {
  const automations = { ...getAutomations() };
  const id = getUniqueId(automations);
  const automation: Automation = { ...newAutomation, id };

  automations[id] = automation;
  await saveChanges({ automations });
  return automation;
}

/**
 * Replaces an existing automation, triggers included
 */
export async function editAutomation(id: string, newAutomation: AutomationDTO): Promise<Automation> {
  const automations = getAutomations();
  if (!Object.hasOwn(automations, id)) {
    throw new AutomationNotFoundError(id);
  }
  const automation: Automation = { ...newAutomation, id };

  await saveChanges({ automations: { ...automations, [id]: automation } });
  return automation;
}

/**
 * Deletes a automation given its ID, its triggers go with it
 */
export async function deleteAutomation(projectRundowns: ProjectRundowns, automationId: string): Promise<void> {
  const automations = { ...getAutomations() };
  // ignore request if automation does not exist
  if (!Object.hasOwn(automations, automationId)) {
    return;
  }

  // prevent deleting a automation that is in use in events
  const isInUse = isAutomationUsed(projectRundowns, automationId);
  if (isInUse) {
    throw new AutomationUsedByEventError(isInUse[0], isInUse[1]);
  }

  delete automations[automationId];
  await saveChanges({ automations });
}

/**
 * Internal utility to patch the automation settings
 */
async function saveChanges(patch: Partial<AutomationSettings>) {
  const automation = getDataProvider().getAutomation();
  await getDataProvider().setAutomation({ ...automation, ...withoutUndefined(patch) });

  notifyChange(RefetchKey.Automation);
}

/** a patch leaves out what it does not change, so undefined keys must not overwrite stored values */
function withoutUndefined(patch: Partial<AutomationSettings>): Partial<AutomationSettings> {
  const defined = Object.entries(patch).filter(([, value]) => value !== undefined);
  return Object.fromEntries(defined) as Partial<AutomationSettings>;
}

/**
 * Returns an ID guaranteed to be unique in an objects keys
 */
function getUniqueId(record: Record<string, unknown>): string {
  let id = '';
  do {
    id = generateId();
  } while (Object.hasOwn(record, id));
  return id;
}
