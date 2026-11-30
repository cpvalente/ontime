import type { SecondarySource } from '../runtime/MessageControl.type.js';
import type { TimerLifeCycle } from './TimerLifecycle.type.js';

export type AutomationSettings = {
  enabledAutomations: boolean;
  enabledOscIn: boolean;
  oscPortIn: number;
  triggers: Trigger[];
  automations: NormalisedAutomation;
};

type AutomationId = string;
export type FilterRule = 'all' | 'any';

export type Automation = {
  id: AutomationId;
  title: string;
  filterRule: FilterRule;
  filters: AutomationFilter[];
  outputs: AutomationOutput[];
  /**
   * set when the automation was made from a recipe, so it can be edited as one
   * an edit which does not send it again makes this a regular automation
   */
  recipe?: AutomationRecipeSource;
};

/** the server stores it as given, recipes and their fields are defined by the client */
export type AutomationRecipeSource = {
  id: string;
  values: Record<string, string>;
};

export type AutomationDTO = Omit<Automation, 'id'>;

export type NormalisedAutomation = Record<AutomationId, Automation>;

export type Trigger = {
  id: string;
  title: string;
  trigger: TimerLifeCycle;
  automationId: AutomationId;
  /** onStart only, does not run when playback resumes from a pause */
  skipOnResume?: boolean;
};

export type TriggerDTO = Omit<Trigger, 'id'>;

export type AutomationFilter = {
  field: string; // this should be a key of a OntimeEvent + custom fields
  operator: 'equals' | 'not_equals' | 'greater_than' | 'less_than' | 'contains' | 'not_contains';
  value: string; // we use string but would coerce to the field value
};

export type AutomationOutput = OSCOutput | HTTPOutput | OntimeAction;

export type OSCOutput = {
  type: 'osc';
  targetIP: string;
  targetPort: number;
  address: string;
  args: string;
};

export type HTTPOutput = {
  type: 'http';
  url: string;
};

const ontimeAuxTriggerAction = [
  'aux1-start',
  'aux1-stop',
  'aux1-pause',
  'aux2-start',
  'aux2-stop',
  'aux2-pause',
  'aux3-start',
  'aux3-stop',
  'aux3-pause',
] as const;

const ontimeAuxSetAction = ['aux1-set', 'aux2-set', 'aux3-set'] as const;

const ontimePlaybackAction = [
  'playback-start',
  'playback-stop',
  'playback-pause',
  'playback-roll',
  'offset-reset',
  'offset-plan',
] as const;

type OntimeAuxTriggerAction = (typeof ontimeAuxTriggerAction)[number];
type OntimeAuxSetAction = (typeof ontimeAuxSetAction)[number];
type OntimePlaybackAction = (typeof ontimePlaybackAction)[number];
type OntimeMessageSet = 'message-set';
type OntimeMessageSecondary = 'message-secondary';

export type OntimeActionKey =
  | OntimeAuxTriggerAction
  | OntimePlaybackAction
  | OntimeAuxSetAction
  | OntimeMessageSet
  | OntimeMessageSecondary;

export const ontimeActionKeyValues: string[] = [
  ...ontimeAuxTriggerAction,
  ...ontimePlaybackAction,
  ...ontimeAuxSetAction,
  'message-set',
  'message-secondary',
];

export type OntimeAction =
  | {
      type: 'ontime';
      action: OntimeAuxTriggerAction;
    }
  | {
      type: 'ontime';
      action: OntimePlaybackAction;
    }
  | {
      type: 'ontime';
      action: OntimeAuxSetAction;
      time: string;
    }
  | {
      type: 'ontime';
      action: OntimeMessageSet;
      text?: string;
      visible?: boolean;
    }
  | {
      type: 'ontime';
      action: OntimeMessageSecondary;
      secondarySource?: SecondarySource;
      text?: string;
    };
