import { type AutomationOutput, type CustomFields, type Filter, type OSCOutput, TimerLifeCycle } from 'ontime-types';

/**
 * Recipes live in this file. An automation made from one stores the recipe id and the values entered,
 * plus the filter and outputs the recipe built. Those keep running as they are: a recipe is only built
 * again when its automation is saved from the recipe form, which then replaces what it sends.
 *
 * Only cosmetic changes are made in place: title, description, warning and field labels.
 * Any other change could alter what an automation does once it is saved again, eg: fields, defaults,
 * trigger, filters or what build sends. Add it as a new recipe with a new id, and mark the old one deprecated.
 *
 * Never change an id, automations find their recipe by it.
 * Deleting a recipe turns its automations into regular ones, mark it deprecated while they may still be edited.
 */

const builtInEventFields = {
  title: { value: 'eventNow.title', label: 'Title' },
  note: { value: 'eventNow.note', label: 'Note' },
  cue: { value: 'eventNow.cue', label: 'Cue' },
} as const;

type BuiltInEventField = keyof typeof builtInEventFields;

export type RecipeField<K extends string = string> = {
  key: K;
  label: string;
  defaultValue: string;
} & (
  | { kind: 'host' | 'port' | 'text' }
  /** picks a field of the current event, its value is the runtime path, eg: eventNow.title */
  | { kind: 'eventField'; builtIn: BuiltInEventField[] }
);

/** stored as the automation's own filter and action */
type RecipeAutomation = { filter: Filter; outputs: AutomationOutput[] };

export type AutomationRecipe<K extends string = string> = {
  /** stored on the automations made from it, never change it */
  id: string;
  /** names the recipe and the automation it creates */
  title: string;
  /** what the recipe does, shown in the picker and the recipe form */
  description: string;
  trigger: TimerLifeCycle;
  /** shown as a warning in the recipe form, for what the recipe cannot check */
  warning?: string;
  /** replaced by a new recipe, hidden from the picker so automations made from it still edit as this recipe */
  deprecated?: true;
  fields: RecipeField<K>[];
  build: (values: Record<K, string>) => RecipeAutomation;
};

export type RecipeGroup = {
  software: string;
  recipes: AutomationRecipe[];
};

/** infers the field keys, so build only reads fields the recipe asks for */
function recipe<K extends string = never>(definition: AutomationRecipe<K>): AutomationRecipe {
  return definition as unknown as AutomationRecipe;
}

const host: RecipeField<'host'> = { key: 'host', label: 'IP address', kind: 'host', defaultValue: '127.0.0.1' };
const port = (defaultValue: string): RecipeField<'port'> => ({
  key: 'port',
  label: 'Port',
  kind: 'port',
  defaultValue,
});
const text = <K extends string>(key: K, label: string, defaultValue: string): RecipeField<K> => ({
  key,
  label,
  kind: 'text',
  defaultValue,
});

/** offers the given event fields and the custom fields, starting on the first given */
const eventField = <K extends string>(key: K, label: string, builtIn: BuiltInEventField[]): RecipeField<K> => ({
  key,
  label,
  kind: 'eventField',
  builtIn,
  defaultValue: builtInEventFields[builtIn[0]].value,
});

const unfiltered = (outputs: AutomationOutput[]): RecipeAutomation => ({
  filter: { rule: 'all', conditions: [] },
  outputs,
});

function osc(target: { host: string; port: string }, address: string, args = ''): OSCOutput {
  return { type: 'osc', targetIP: target.host, targetPort: Number(target.port), address, args };
}

const vmix = ({ host, port }: { host: string; port: string }, query: string) => ({
  type: 'http' as const,
  url: `http://${host}:${port}/api/?${query}`,
});

// TODO: the current Companion HTTP API takes POST, which HTTP outputs cannot send yet
// the deprecated GET API needs "Deprecated HTTP API" enabled in the Companion settings
const companion = ({ host, port }: { host: string; port: string }, path: string) => ({
  type: 'http' as const,
  url: `http://${host}:${port}${path}`,
});

const propresenter = ({ host, port }: { host: string; port: string }, path: string) => ({
  type: 'http' as const,
  url: `http://${host}:${port}/v1${path}`,
});

const vmixInput = text('input', 'Input name or number', '1');

export const recipeGroups: RecipeGroup[] = [
  {
    software: 'Ontime',
    recipes: [
      recipe({
        id: 'ontime-start-aux1',
        title: 'Start aux timer 1',
        description: 'Sets aux timer 1 to a duration and starts it when an event starts.',
        trigger: TimerLifeCycle.onStart,
        fields: [text('duration', 'Duration', '5m')],
        build: ({ duration }) =>
          unfiltered([
            { type: 'ontime', action: 'aux1-set', time: duration },
            { type: 'ontime', action: 'aux1-start' },
          ]),
      }),
      recipe({
        id: 'ontime-show-message',
        title: 'Show a timer message',
        description: 'Shows a message on the timer view when an event reaches its danger time.',
        trigger: TimerLifeCycle.onDanger,
        fields: [text('message', 'Message', 'Please wrap up')],
        build: ({ message }) => unfiltered([{ type: 'ontime', action: 'message-set', text: message, visible: true }]),
      }),
      recipe({
        id: 'ontime-hide-message',
        title: 'Hide the timer message',
        description: 'Clears and hides the timer message when an event finishes.',
        trigger: TimerLifeCycle.onFinish,
        fields: [],
        build: () => unfiltered([{ type: 'ontime', action: 'message-set', text: '', visible: false }]),
      }),
      recipe({
        id: 'ontime-reset-offset-at-show-start',
        title: 'Reset the offset when the show starts',
        description: 'Resets the offset when the first event of the rundown starts, so the show starts on time.',
        trigger: TimerLifeCycle.onStart,
        fields: [],
        build: () => ({
          filter: {
            rule: 'all',
            conditions: [{ field: 'rundown.selectedEventIndex', operator: 'equals', value: '0' }],
          },
          outputs: [{ type: 'ontime', action: 'offset-reset' }],
        }),
      }),
    ],
  },
  {
    software: 'QLab',
    recipes: [
      recipe({
        id: 'qlab-start-cue',
        title: 'QLab: fire the matching cue',
        description:
          'Starts the QLab cue numbered like the event cue, or a custom field. Events where it is empty are skipped.',
        trigger: TimerLifeCycle.onStart,
        fields: [host, port('53000'), eventField('cue', 'Cue number from', ['cue'])],
        build: ({ cue, ...target }) => ({
          // without a cue the address would be /cue//start
          filter: { rule: 'all', conditions: [{ field: cue, operator: 'not_equals', value: '' }] },
          outputs: [osc(target, `/cue/{{${cue}}}/start`)],
        }),
      }),
      recipe({
        id: 'qlab-go',
        title: 'QLab: GO',
        description: 'Sends GO to the QLab workspace, firing its next cue.',
        trigger: TimerLifeCycle.onStart,
        fields: [host, port('53000')],
        build: (target) => unfiltered([osc(target, '/go')]),
      }),
      recipe({
        id: 'qlab-panic',
        title: 'QLab: panic',
        description: 'Stops everything in the QLab workspace when playback stops.',
        trigger: TimerLifeCycle.onStop,
        fields: [host, port('53000')],
        build: (target) => unfiltered([osc(target, '/panic')]),
      }),
    ],
  },
  {
    software: 'disguise',
    recipes: [
      recipe({
        id: 'disguise-next-section',
        title: 'disguise: next section',
        description: 'Moves the disguise transport to the next section of its timeline.',
        trigger: TimerLifeCycle.onStart,
        fields: [host, port('7400')],
        build: (target) => unfiltered([osc(target, '/d3/showcontrol/nextsection')]),
      }),
      recipe({
        id: 'disguise-matching-cue',
        title: 'disguise: go to the matching cue',
        description:
          'Jumps the disguise transport to the cue numbered like the event cue, or a custom field. Events where it is empty are skipped.',
        trigger: TimerLifeCycle.onStart,
        warning:
          'disguise expects each part of a cue number as a separate value, eg: 1.2.5 as 1 2 5. ' +
          'Ontime sends the cue as one value, so use whole number cues to match disguise reliably.',
        fields: [host, port('7400'), eventField('cue', 'Cue number from', ['cue'])],
        build: ({ cue, ...target }) => ({
          filter: { rule: 'all', conditions: [{ field: cue, operator: 'not_equals', value: '' }] },
          outputs: [osc(target, '/d3/showcontrol/cue', `{{${cue}}}`)],
        }),
      }),
    ],
  },
  {
    software: 'grandMA3',
    recipes: [
      recipe({
        id: 'grandma3-goto-cue',
        title: 'grandMA3: go to the matching cue',
        description:
          'Goes to the cue numbered like the event cue, or a custom field, on a grandMA3 executor. Events where it is empty are skipped.',
        trigger: TimerLifeCycle.onStart,
        warning:
          'Set Receive Command to Yes on the grandMA3 OSC line, with the same port. ' +
          'If that line has a prefix, this recipe will not match it.',
        fields: [
          host,
          port('8000'),
          text('executor', 'Executor', '201'),
          eventField('cue', 'Cue number from', ['cue']),
        ],
        build: ({ executor, cue, ...target }) => ({
          filter: { rule: 'all', conditions: [{ field: cue, operator: 'not_equals', value: '' }] },
          // quoted, so grandMA3 receives the command as one string
          outputs: [osc(target, '/cmd', `"Goto Cue {{${cue}}} Executor ${executor}"`)],
        }),
      }),
    ],
  },
  {
    software: 'Companion',
    recipes: [
      recipe({
        id: 'companion-press-button',
        title: 'Companion: press a button',
        description: 'Presses a button on a Companion page, running its actions.',
        trigger: TimerLifeCycle.onStart,
        fields: [host, port('8000'), text('page', 'Page', '1'), text('button', 'Button number', '1')],
        build: ({ page, button, ...target }) =>
          unfiltered([companion(target, `/press/bank/${encodeURIComponent(page)}/${encodeURIComponent(button)}`)]),
      }),
      recipe({
        id: 'companion-title-variable',
        title: 'Companion: event title into a variable',
        description: 'Writes the event title into a Companion custom variable when an event loads.',
        trigger: TimerLifeCycle.onLoad,
        fields: [host, port('8000'), text('variable', 'Custom variable', 'ontime_title')],
        // TODO: the title is not URL encoded when it is sent, a title with & # or + breaks the request
        build: ({ variable, ...target }) =>
          unfiltered([
            companion(target, `/set/custom-variable/${encodeURIComponent(variable)}?value={{eventNow.title}}`),
          ]),
      }),
    ],
  },
  {
    software: 'vMix',
    recipes: [
      recipe({
        id: 'vmix-overlay-input',
        title: 'vMix: overlay an input',
        description: 'Brings a vMix input on as overlay 1 when an event reaches its warning time.',
        trigger: TimerLifeCycle.onWarning,
        fields: [host, port('8088'), vmixInput],
        build: ({ input, ...target }) =>
          unfiltered([vmix(target, `Function=OverlayInput1In&Input=${encodeURIComponent(input)}`)]),
      }),
      recipe({
        id: 'vmix-cut-input',
        title: 'vMix: cut to an input',
        description: 'Cuts the vMix program to an input when an event starts.',
        trigger: TimerLifeCycle.onStart,
        fields: [host, port('8088'), vmixInput],
        build: ({ input, ...target }) =>
          unfiltered([vmix(target, `Function=CutDirect&Input=${encodeURIComponent(input)}`)]),
      }),
      recipe({
        id: 'vmix-title-graphic',
        title: 'vMix: event title into a graphic',
        description: 'Writes an event field into a vMix title text field, then brings that input on as overlay 1.',
        trigger: TimerLifeCycle.onStart,
        fields: [
          host,
          port('8088'),
          vmixInput,
          text('textField', 'Text field', 'Headline.Text'),
          eventField('field', 'Event field', ['title', 'note']),
        ],
        // TODO: the field value is not URL encoded when it is sent, a value with & # or + breaks the request
        build: ({ input, textField, field, ...target }) =>
          unfiltered([
            vmix(
              target,
              `Function=SetText&Input=${encodeURIComponent(input)}&SelectedName=${encodeURIComponent(textField)}&Value={{${field}}}`,
            ),
            vmix(target, `Function=OverlayInput1In&Input=${encodeURIComponent(input)}`),
          ]),
      }),
    ],
  },
  {
    software: 'ProPresenter',
    recipes: [
      recipe({
        id: 'propresenter-next-slide',
        title: 'ProPresenter: next slide',
        description: 'Triggers the next slide of the active ProPresenter presentation.',
        trigger: TimerLifeCycle.onStart,
        fields: [host, port('1025')],
        build: (target) => unfiltered([propresenter(target, '/presentation/active/next/trigger')]),
      }),
      recipe({
        id: 'propresenter-macro',
        title: 'ProPresenter: trigger a macro',
        description: 'Triggers a ProPresenter macro by name, UUID or index.',
        trigger: TimerLifeCycle.onStart,
        fields: [host, port('1025'), text('macro', 'Macro name, UUID or index', '1')],
        build: ({ macro, ...target }) =>
          unfiltered([propresenter(target, `/macro/${encodeURIComponent(macro)}/trigger`)]),
      }),
      recipe({
        id: 'propresenter-clear-slide',
        title: 'ProPresenter: clear the slide',
        description: 'Clears the ProPresenter slide layer when playback stops.',
        trigger: TimerLifeCycle.onStop,
        fields: [host, port('1025')],
        build: (target) => unfiltered([propresenter(target, '/clear/layer/slide')]),
      }),
    ],
  },
];

/**
 * Ontime Cloud cannot send OSC, and this machine is the cloud server rather than one on the venue network,
 * so OSC recipes are left out and targets start empty
 */
export function forOntimeCloud(groups: RecipeGroup[]): RecipeGroup[] {
  return groups
    .map(({ software, recipes }) => ({
      software,
      recipes: recipes
        .filter((recipe) => recipe.build(defaultValues(recipe)).outputs.every(({ type }) => type !== 'osc'))
        .map((recipe) => ({
          ...recipe,
          fields: recipe.fields.map((field) => (field.kind === 'host' ? { ...field, defaultValue: '' } : field)),
        })),
    }))
    .filter(({ recipes }) => recipes.length > 0);
}

export function findRecipe(id: string): AutomationRecipe | undefined {
  return recipeGroups.flatMap(({ recipes }) => recipes).find((recipe) => recipe.id === id);
}

/** the recipes offered for new automations */
export function listedRecipes(groups: RecipeGroup[]): RecipeGroup[] {
  return groups
    .map(({ software, recipes }) => ({ software, recipes: recipes.filter(({ deprecated }) => !deprecated) }))
    .filter(({ recipes }) => recipes.length > 0);
}

/** keeps the recipes whose software or title contains every word of the query */
export function searchRecipes(groups: RecipeGroup[], query: string): RecipeGroup[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return groups;
  return groups
    .map(({ software, recipes }) => ({
      software,
      recipes: recipes.filter((recipe) => {
        const text = `${software} ${recipe.title}`.toLowerCase();
        return words.every((word) => text.includes(word));
      }),
    }))
    .filter(({ recipes }) => recipes.length > 0);
}

export function eventFieldOptions(builtIn: BuiltInEventField[], customFields: CustomFields) {
  return [
    ...builtIn.map((field) => builtInEventFields[field]),
    ...customFields.map(({ key, label }) => ({ value: `eventNow.custom.${key}`, label: `Custom: ${label}` })),
  ];
}

export function defaultValues({ fields }: AutomationRecipe): Record<string, string> {
  return Object.fromEntries(fields.map(({ key, defaultValue }) => [key, defaultValue]));
}

/** names the first field which cannot be used, or undefined when the recipe can be built */
export function findInvalidField(recipe: AutomationRecipe, values: Record<string, string>): string | undefined {
  for (const { key, label, kind } of recipe.fields) {
    const value = values[key]?.trim() ?? '';
    if (value === '') {
      return `${label} is required`;
    }
    if (kind === 'port') {
      const port = Number(value);
      if (!Number.isInteger(port) || port < 1 || port > 65535) {
        return `${label} must be a number between 1 and 65535`;
      }
    }
  }
  return undefined;
}
