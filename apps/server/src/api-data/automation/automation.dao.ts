import {
  type Automation,
  type AutomationDTO,
  type AutomationSettings,
  type NormalisedAutomation,
  type ProjectRundowns,
  RefetchKey,
  type SharedAction,
  type SharedActionDTO,
  type SharedFilter,
  type SharedFilterDTO,
} from 'ontime-types';
import { generateId } from 'ontime-utils';

import { getDataProvider } from '../../classes/data-provider/DataProvider.js';
import { notifyChange } from '../../services/change-service/change.service.js';
import {
  ActionNotFoundError,
  AutomationNotFoundError,
  AutomationUsedByEventError,
  FilterNotFoundError,
  MissingSharedItemError,
  SharedItemInUseError,
} from './automation.errors.js';
import {
  type TriggerIndex,
  buildTriggerIndex,
  findAutomationsUsingAction,
  findAutomationsUsingFilter,
  findMissingReference,
  isAutomationUsed,
} from './automation.utils.js';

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
 * @throws if an automation uses a shared filter or action which is not in the result
 */
export async function editAutomationSettings(settings: Partial<AutomationSettings>): Promise<AutomationSettings> {
  const result = { ...getAutomationSettings(), ...withoutUndefined(settings) };
  assertReferencesExist(Object.values(result.automations), result);
  await saveChanges(settings);
  return getAutomationSettings();
}

/**
 * Deletes all project automations with their shared filters and actions
 * We do this together to avoid issues with missing references
 */
export async function deleteAll() {
  await saveChanges({ automations: {}, filters: {}, actions: {} });
}

/**
 * Adds a validated automation to the store
 * @throws if it uses a shared filter or action which does not exist
 */
export async function addAutomation(newAutomation: AutomationDTO): Promise<Automation> {
  const settings = getAutomationSettings();
  const automations = { ...settings.automations };
  const id = getUniqueId(automations);
  const automation: Automation = { ...newAutomation, id };
  assertReferencesExist([automation], settings);

  automations[id] = automation;
  await saveChanges({ automations });
  return automation;
}

/**
 * Replaces an existing automation, triggers included
 * @throws if it uses a shared filter or action which does not exist
 */
export async function editAutomation(id: string, newAutomation: AutomationDTO): Promise<Automation> {
  const settings = getAutomationSettings();
  if (!Object.hasOwn(settings.automations, id)) {
    throw new AutomationNotFoundError(id);
  }
  const automation: Automation = { ...newAutomation, id };
  assertReferencesExist([automation], settings);

  await saveChanges({ automations: { ...settings.automations, [id]: automation } });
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
 * Adds a validated shared filter to the store
 */
export async function addFilter(newFilter: SharedFilterDTO): Promise<SharedFilter> {
  const filters = { ...getAutomationSettings().filters };
  const id = getUniqueId(filters);
  const filter: SharedFilter = { ...newFilter, id };
  filters[id] = filter;
  await saveChanges({ filters });
  return filter;
}

/**
 * Replaces a shared filter, every automation using it gets the change
 */
export async function editFilter(id: string, newFilter: SharedFilterDTO): Promise<SharedFilter> {
  const filters = { ...getAutomationSettings().filters };
  if (!Object.hasOwn(filters, id)) {
    throw new FilterNotFoundError(id);
  }
  const filter: SharedFilter = { ...newFilter, id };
  filters[id] = filter;
  await saveChanges({ filters });
  return filter;
}

/**
 * Deletes a shared filter which no automation uses
 */
export async function deleteFilter(id: string): Promise<void> {
  const { automations, filters } = getAutomationSettings();
  if (!Object.hasOwn(filters, id)) {
    return;
  }
  const users = findAutomationsUsingFilter(automations, id);
  if (users.length > 0) {
    throw new SharedItemInUseError('filter', users[0]?.title ?? 'Unknown automation', users.length - 1);
  }

  const remaining = { ...filters };
  delete remaining[id];
  await saveChanges({ filters: remaining });
}

/**
 * Gives every automation using the shared filter its own copy of it, so the filter can be deleted
 */
export async function inlineFilter(id: string): Promise<void> {
  const { automations, filters } = getAutomationSettings();
  const shared = filters[id];
  const users = shared ? findAutomationsUsingFilter(automations, id) : [];
  if (users.length === 0) return;

  const { rule, conditions } = shared;
  const updated = { ...automations };
  for (const automation of users) {
    updated[automation.id] = {
      ...automation,
      filter: { type: 'local', filter: { rule, conditions: [...conditions] } },
    };
  }
  await saveChanges({ automations: updated });
}

/**
 * Adds a validated shared action to the store
 */
export async function addAction(newAction: SharedActionDTO): Promise<SharedAction> {
  const actions = { ...getAutomationSettings().actions };
  const id = getUniqueId(actions);
  const action: SharedAction = { ...newAction, id };
  actions[id] = action;
  await saveChanges({ actions });
  return action;
}

/**
 * Replaces a shared action, every automation using it gets the change
 */
export async function editAction(id: string, newAction: SharedActionDTO): Promise<SharedAction> {
  const actions = { ...getAutomationSettings().actions };
  if (!Object.hasOwn(actions, id)) {
    throw new ActionNotFoundError(id);
  }
  const action: SharedAction = { ...newAction, id };
  actions[id] = action;
  await saveChanges({ actions });
  return action;
}

/**
 * Deletes a shared action which no automation uses
 */
export async function deleteAction(id: string): Promise<void> {
  const { automations, actions } = getAutomationSettings();
  if (!Object.hasOwn(actions, id)) {
    return;
  }
  const users = findAutomationsUsingAction(automations, id);
  if (users.length > 0) {
    throw new SharedItemInUseError('action', users[0]?.title ?? 'Unknown automation', users.length - 1);
  }

  const remaining = { ...actions };
  delete remaining[id];
  await saveChanges({ actions: remaining });
}

/**
 * Gives every automation using the shared action its own copy of it, so the action can be deleted
 */
export async function inlineAction(id: string): Promise<void> {
  const { automations, actions } = getAutomationSettings();
  const shared = actions[id];
  const users = shared ? findAutomationsUsingAction(automations, id) : [];
  if (users.length === 0) return;

  const updated = { ...automations };
  for (const automation of users) {
    updated[automation.id] = { ...automation, action: { type: 'local', outputs: [...shared.outputs] } };
  }
  await saveChanges({ automations: updated });
}

function assertReferencesExist(
  automations: Automation[],
  settings: Pick<AutomationSettings, 'filters' | 'actions'>,
): void {
  const missing = findMissingReference(automations, settings);
  if (missing) {
    throw new MissingSharedItemError(missing.kind, missing.id, missing.automationTitle);
  }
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
