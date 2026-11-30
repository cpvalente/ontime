import { type AutomationDTO, type OSCOutput, TimerLifeCycle } from 'ontime-types';

export type RecipeField<K extends string = string> = {
  key: K;
  label: string;
  kind: 'host' | 'port' | 'text';
  defaultValue: string;
};

type RecipeAutomation = Pick<AutomationDTO, 'filterRule' | 'filters' | 'outputs'>;

export type AutomationRecipe<K extends string = string> = {
  /** stored on the automations made from it, never change it */
  id: string;
  /** names the recipe and the automation it creates */
  title: string;
  trigger: TimerLifeCycle;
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

const unfiltered = (outputs: AutomationDTO['outputs']): RecipeAutomation => ({
  filterRule: 'all',
  filters: [],
  outputs,
});

function osc(target: { host: string; port: string }, address: string, args = ''): OSCOutput {
  return { type: 'osc', targetIP: target.host, targetPort: Number(target.port), address, args };
}

const vmix = ({ host, port }: { host: string; port: string }, query: string) => ({
  type: 'http' as const,
  url: `http://${host}:${port}/api/?${query}`,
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
        trigger: TimerLifeCycle.onDanger,
        fields: [text('message', 'Message', 'Please wrap up')],
        build: ({ message }) => unfiltered([{ type: 'ontime', action: 'message-set', text: message, visible: true }]),
      }),
      recipe({
        id: 'ontime-hide-message',
        title: 'Hide the timer message',
        trigger: TimerLifeCycle.onFinish,
        fields: [],
        build: () => unfiltered([{ type: 'ontime', action: 'message-set', text: '', visible: false }]),
      }),
      recipe({
        id: 'ontime-reset-offset-at-show-start',
        title: 'Reset the offset when the show starts',
        trigger: TimerLifeCycle.onStart,
        fields: [],
        build: () => ({
          filterRule: 'all',
          filters: [{ field: 'rundown.selectedEventIndex', operator: 'equals', value: '0' }],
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
        trigger: TimerLifeCycle.onStart,
        fields: [host, port('53000')],
        build: (target) => ({
          filterRule: 'all',
          // without a cue the address would be /cue//start
          filters: [{ field: 'eventNow.cue', operator: 'not_equals', value: '' }],
          outputs: [osc(target, '/cue/{{eventNow.cue}}/start')],
        }),
      }),
      recipe({
        id: 'qlab-go',
        title: 'QLab: GO',
        trigger: TimerLifeCycle.onStart,
        fields: [host, port('53000')],
        build: (target) => unfiltered([osc(target, '/go')]),
      }),
      recipe({
        id: 'qlab-panic',
        title: 'QLab: panic',
        trigger: TimerLifeCycle.onStop,
        fields: [host, port('53000')],
        build: (target) => unfiltered([osc(target, '/panic')]),
      }),
    ],
  },
  {
    software: 'Companion',
    recipes: [
      recipe({
        id: 'companion-press-button',
        title: 'Companion: press a button',
        trigger: TimerLifeCycle.onStart,
        fields: [
          host,
          port('12321'),
          text('page', 'Page', '1'),
          text('row', 'Row', '0'),
          text('column', 'Column', '0'),
        ],
        build: ({ page, row, column, ...target }) =>
          unfiltered([osc(target, `/location/${page}/${row}/${column}/press`)]),
      }),
      recipe({
        id: 'companion-title-variable',
        title: 'Companion: event title into a variable',
        trigger: TimerLifeCycle.onLoad,
        fields: [host, port('12321'), text('variable', 'Custom variable', 'ontime_title')],
        build: ({ variable, ...target }) =>
          // quoted, so a title with spaces stays one argument
          unfiltered([osc(target, `/custom-variable/${variable}/value`, '"{{eventNow.title}}"')]),
      }),
    ],
  },
  {
    software: 'vMix',
    recipes: [
      recipe({
        id: 'vmix-overlay-input',
        title: 'vMix: overlay an input',
        trigger: TimerLifeCycle.onWarning,
        fields: [host, port('8088'), vmixInput],
        build: ({ input, ...target }) =>
          unfiltered([vmix(target, `Function=OverlayInput1In&Input=${encodeURIComponent(input)}`)]),
      }),
      recipe({
        id: 'vmix-cut-input',
        title: 'vMix: cut to an input',
        trigger: TimerLifeCycle.onStart,
        fields: [host, port('8088'), vmixInput],
        build: ({ input, ...target }) =>
          unfiltered([vmix(target, `Function=CutDirect&Input=${encodeURIComponent(input)}`)]),
      }),
      recipe({
        id: 'vmix-title-graphic',
        title: 'vMix: event title into a graphic',
        trigger: TimerLifeCycle.onLoad,
        fields: [host, port('8088'), vmixInput, text('textField', 'Text field', 'Headline.Text')],
        build: ({ input, textField, ...target }) =>
          unfiltered([
            vmix(
              target,
              `Function=SetText&Input=${encodeURIComponent(input)}&SelectedName=${encodeURIComponent(textField)}&Value={{eventNow.title}}`,
            ),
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
        trigger: TimerLifeCycle.onStart,
        fields: [host, port('1025')],
        build: (target) => unfiltered([propresenter(target, '/presentation/active/next/trigger')]),
      }),
      recipe({
        id: 'propresenter-macro',
        title: 'ProPresenter: trigger a macro',
        trigger: TimerLifeCycle.onStart,
        fields: [host, port('1025'), text('macro', 'Macro name, UUID or index', '1')],
        build: ({ macro, ...target }) =>
          unfiltered([propresenter(target, `/macro/${encodeURIComponent(macro)}/trigger`)]),
      }),
      recipe({
        id: 'propresenter-clear-slide',
        title: 'ProPresenter: clear the slide',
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
