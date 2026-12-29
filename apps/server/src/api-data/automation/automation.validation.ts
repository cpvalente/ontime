import { isIP } from 'node:net';

import {
  type AutomationOutput,
  TimerLifeCycle,
  ontimeAuxSetAction,
  ontimeAuxTriggerAction,
  ontimePlaybackAction,
} from 'ontime-types';
import { z } from 'zod';

import { validateBody, validateQuery } from '../../middleware/validation.js';
import { replaceHTTPTemplatesForValidation, replaceTemplatesForValidation } from './utils/automation.templates.js';
import { isHostname } from './utils/automation.utils.js';

const filterConditionSchema = z.object({
  field: z.string(),
  operator: z.enum(['equals', 'not_equals', 'greater_than', 'less_than', 'contains', 'not_contains']),
  value: z.string(),
});

const filterSchema = z.object({
  rule: z.enum(['all', 'any']),
  conditions: z.array(filterConditionSchema),
});

function isOscTarget(value: string): boolean {
  const target = replaceTemplatesForValidation(value, 'template.local');
  return isIP(target) === 4 || isHostname(target);
}

const oscOutputSchema = z.object({
  type: z.literal('osc'),
  targetIP: z.string().trim().refine(isOscTarget, 'Invalid OSC target'),
  targetPort: z.number().int('Invalid OSC port').min(1, 'Invalid OSC port').max(65535, 'Invalid OSC port'),
  address: z.string(),
  args: z.string(),
});

function isHttpUrl(value: string): boolean {
  const url = URL.parse(replaceHTTPTemplatesForValidation(value));
  return url !== null && (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname !== '';
}

const httpOutputSchema = z.object({
  type: z.literal('http'),
  url: z.string().refine(isHttpUrl, 'Invalid HTTP URL'),
});

/** an empty text leaves the message as it is */
const messageTextSchema = z.string().transform((text) => (text === '' ? undefined : text));

/** null clears the secondary source, as does a source we do not know */
const secondarySourceSchema = z.enum(['aux1', 'aux2', 'aux3', 'secondary']).nullable();

const ontimeActionSchema = z.discriminatedUnion(
  'action',
  [
    z.object({
      type: z.literal('ontime'),
      action: z.enum([...ontimeAuxTriggerAction, ...ontimePlaybackAction]),
    }),
    z.object({
      type: z.literal('ontime'),
      action: z.enum(ontimeAuxSetAction),
      time: z.string(),
    }),
    z.object({
      type: z.literal('ontime'),
      action: z.literal('message-set'),
      text: messageTextSchema,
      visible: z.boolean().optional(),
    }),
    z.object({
      type: z.literal('ontime'),
      action: z.literal('message-secondary'),
      text: messageTextSchema.optional(),
      secondarySource: z
        .string()
        .nullable()
        .transform((source) => secondarySourceSchema.catch(null).parse(source))
        .optional(),
    }),
  ],
  'Invalid Ontime action',
);

export const outputSchema = z.discriminatedUnion(
  'type',
  [oscOutputSchema, httpOutputSchema, ontimeActionSchema],
  'Invalid automation output',
) satisfies z.ZodType<AutomationOutput>;

const triggersSchema = z
  .array(z.enum(TimerLifeCycle))
  .refine((triggers) => new Set(triggers).size === triggers.length, {
    message: 'An automation can only have one trigger per lifecycle',
  });

export const automationSchema = z.object({
  title: z.string(),
  triggers: triggersSchema,
  filter: filterSchema,
  outputs: z.array(outputSchema),
});

/** automations are changed through their own routes, here they are dropped */
export const automationSettingsSchema = z.object({
  enabledAutomations: z.boolean(),
  enabledOscIn: z.boolean(),
  oscPortIn: z.number().int().min(1024).max(65535),
});

export const validateAutomationSettings = validateBody(automationSettingsSchema);
export const validateAutomation = validateBody(automationSchema);

/** an automation which events use is only deleted when it is also removed from them */
export const validateDeleteAutomation = validateQuery(
  z.object({ removeFromEvents: z.enum(['true', 'false']).optional() }),
);

/** without a rundown, the triggers are removed from all of them */
export const validateRemoveTriggers = validateQuery(z.object({ rundownId: z.string().min(1).optional() }));

export const validateTestPayload = validateBody(outputSchema);
