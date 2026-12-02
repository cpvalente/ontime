import { isIP } from 'node:net';

import { body } from 'express-validator';
import {
  AutomationOutput,
  AutomationTrigger,
  HTTPOutput,
  OSCOutput,
  OntimeAction,
  SecondarySource,
  TimerLifeCycle,
} from 'ontime-types';
import { getErrorMessage } from 'ontime-utils';
import { z } from 'zod';

import { requestValidationFunction, validateBody } from '../../middleware/validation.js';
import * as assert from '../../utils/assert.js';
import { isHostname, isOntimeActionAction } from './automation.utils.js';

const filterConditionSchema = z.object({
  field: z.string(),
  operator: z.enum(['equals', 'not_equals', 'greater_than', 'less_than', 'contains', 'not_contains']),
  value: z.string(),
});

const filterSchema = z.object({
  rule: z.enum(['all', 'any']),
  conditions: z.array(filterConditionSchema),
});

/** outputs keep the checks and clean up of parseOutput() */
const outputSchema = z.unknown().transform((value, context): AutomationOutput => {
  try {
    return parseOutput(value);
  } catch (error) {
    context.issues.push({ code: 'custom', message: getErrorMessage(error), input: value });
    return z.NEVER;
  }
});

const triggerSchema = z
  .object({
    cycle: z.enum(TimerLifeCycle),
    skipOnResume: z.boolean().optional(),
  })
  // skipOnResume only means something on start, it is left out elsewhere
  .transform(({ cycle, skipOnResume }): AutomationTrigger =>
    cycle === TimerLifeCycle.onStart ? { cycle, skipOnResume: skipOnResume === true } : { cycle },
  );

const triggersSchema = z
  .array(triggerSchema)
  .refine((triggers) => new Set(triggers.map(({ cycle }) => cycle)).size === triggers.length, {
    message: 'An automation can only have one trigger per lifecycle',
  });

const filterSourceSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('local'), filter: filterSchema }),
  z.object({ type: z.literal('shared'), filterId: z.string().trim().min(1) }),
]);

const actionSourceSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('local'), outputs: z.array(outputSchema) }),
  z.object({ type: z.literal('shared'), actionId: z.string().trim().min(1) }),
]);

const recipeSourceSchema = z.object({
  id: z.string(),
  values: z.record(z.string(), z.string()),
});

export const automationSchema = z.object({
  title: z.string(),
  triggers: triggersSchema,
  filter: filterSourceSchema,
  action: actionSourceSchema,
  recipe: recipeSourceSchema.optional(),
});

export const sharedFilterSchema = filterSchema.extend({
  title: z.string().trim().min(1),
});

export const sharedActionSchema = z.object({
  title: z.string().trim().min(1),
  outputs: z.array(outputSchema),
});

/** gives each item of a record the id it is stored under */
function withIds<T extends object>(record: Record<string, T>): Record<string, T & { id: string }> {
  return Object.fromEntries(Object.entries(record).map(([id, value]) => [id, { ...value, id }]));
}

export const automationSettingsSchema = z.object({
  enabledAutomations: z.boolean(),
  enabledOscIn: z.boolean(),
  oscPortIn: z.number().int().min(0).max(65535),
  automations: z.record(z.string(), automationSchema).transform(withIds).optional(),
  filters: z.record(z.string(), sharedFilterSchema).transform(withIds).optional(),
  actions: z.record(z.string(), sharedActionSchema).transform(withIds).optional(),
});

export const validateAutomationSettings = validateBody(automationSettingsSchema);
export const validateAutomation = validateBody(automationSchema);
export const validateSharedFilter = validateBody(sharedFilterSchema);
export const validateSharedAction = validateBody(sharedActionSchema);

export const validateTestPayload = [body().custom(parseOutput), requestValidationFunction];

/**
 * Sanitises an output object
 * @Throws if the output is invalid
 */
export function parseOutput(maybeOutput: unknown): AutomationOutput {
  assert.isObject(maybeOutput);
  assert.hasKeys(maybeOutput, ['type']);

  const { type } = maybeOutput;
  assert.isString(type);

  if (type === 'osc') {
    return parseOSCOutput(maybeOutput);
  } else if (type === 'http') {
    return parseHTTPOutput(maybeOutput);
  } else if (type === 'ontime') {
    return parseOntimeAction(maybeOutput);
  } else {
    throw new Error('Invalid automation output');
  }
}

function parseOSCOutput(maybeOSCOutput: object): OSCOutput {
  assert.hasKeys(maybeOSCOutput, ['targetIP', 'targetPort', 'address', 'args']);
  assert.isString(maybeOSCOutput.targetIP);
  assert.isNumber(maybeOSCOutput.targetPort);
  assert.isString(maybeOSCOutput.address);
  assert.isString(maybeOSCOutput.args);

  const targetIP = maybeOSCOutput.targetIP.trim();
  const target = replaceTemplatesForValidation(targetIP, 'template.local');
  if (isIP(target) !== 4 && !isHostname(target)) {
    throw new Error('Invalid OSC target');
  }
  if (
    !Number.isInteger(maybeOSCOutput.targetPort) ||
    maybeOSCOutput.targetPort < 1 ||
    maybeOSCOutput.targetPort > 65535
  ) {
    throw new Error('Invalid OSC port');
  }

  return {
    type: 'osc',
    targetIP,
    targetPort: maybeOSCOutput.targetPort,
    address: maybeOSCOutput.address,
    args: maybeOSCOutput.args,
  };
}

function parseHTTPOutput(maybeHTTPOutput: object): HTTPOutput {
  assert.hasKeys(maybeHTTPOutput, ['url']);
  assert.isString(maybeHTTPOutput.url);

  try {
    const url = new URL(replaceHTTPTemplatesForValidation(maybeHTTPOutput.url));
    if ((url.protocol !== 'http:' && url.protocol !== 'https:') || !url.hostname) {
      throw new Error('Invalid HTTP URL');
    }
  } catch {
    throw new Error('Invalid HTTP URL');
  }

  return {
    type: 'http',
    url: maybeHTTPOutput.url,
  };
}

/** Replaces runtime values so their surrounding host or URL syntax can be validated before execution. */
function replaceTemplatesForValidation(value: string, replacement: string): string {
  return value.replace(/{{.*?}}/g, replacement);
}

function replaceHTTPTemplatesForValidation(value: string): string {
  if (/^{{.*?}}$/.test(value)) {
    return 'https://template.local';
  }
  return replaceTemplatesForValidation(value, 'template');
}

function parseOntimeAction(maybeOntimeAction: object): OntimeAction {
  assert.hasKeys(maybeOntimeAction, ['action']);
  assert.isString(maybeOntimeAction.action);

  if (!isOntimeActionAction(maybeOntimeAction.action)) {
    throw new Error('Invalid Ontime action');
  }

  // we know we have a valid action, deal with special cases

  if (
    maybeOntimeAction.action === 'aux1-set' ||
    maybeOntimeAction.action === 'aux2-set' ||
    maybeOntimeAction.action === 'aux3-set'
  ) {
    assert.hasKeys(maybeOntimeAction, ['time']);
    assert.isString(maybeOntimeAction.time);

    return {
      type: 'ontime',
      action: maybeOntimeAction.action,
      time: maybeOntimeAction.time,
    };
  }

  if (maybeOntimeAction.action === 'message-set') {
    assert.hasKeys(maybeOntimeAction, ['text']);
    assert.isString(maybeOntimeAction.text);
    let visible: boolean | undefined = undefined;
    if ('visible' in maybeOntimeAction) {
      assert.isBoolean(maybeOntimeAction.visible);
      visible = maybeOntimeAction.visible;
    }

    return {
      type: 'ontime',
      action: 'message-set',
      text: indeterminateText(maybeOntimeAction.text),
      visible,
    };
  }

  if (maybeOntimeAction.action === 'message-secondary') {
    // the secondary text is optional, an empty string is treated as no change
    let text: string | undefined = undefined;
    if ('text' in maybeOntimeAction) {
      assert.isString(maybeOntimeAction.text);
      text = indeterminateText(maybeOntimeAction.text);
    }

    if (!('secondarySource' in maybeOntimeAction) || maybeOntimeAction.secondarySource === undefined) {
      return {
        type: 'ontime',
        action: 'message-secondary',
        text,
      };
    }

    // null is used to clear the secondary source
    if (maybeOntimeAction.secondarySource === null) {
      return {
        type: 'ontime',
        action: 'message-secondary',
        secondarySource: null,
        text,
      };
    }

    assert.isString(maybeOntimeAction.secondarySource);
    return {
      type: 'ontime',
      action: 'message-secondary',
      secondarySource: chooseSecondarySource(maybeOntimeAction.secondarySource),
      text,
    };
  }

  return {
    type: 'ontime',
    action: maybeOntimeAction.action,
  };
}

/**
 * Helper function to parse a text which may be indeterminate
 * "some text" -> string
 * "" -> undefined
 */
function indeterminateText(value: string): string | undefined {
  return value === '' ? undefined : value;
}

/**
 * Helper function to validate the secondary source
 */
function chooseSecondarySource(value: string): SecondarySource {
  if (value === 'aux1') return 'aux1';
  if (value === 'aux2') return 'aux2';
  if (value === 'aux3') return 'aux3';
  if (value === 'secondary') return 'secondary';
  return null;
}
