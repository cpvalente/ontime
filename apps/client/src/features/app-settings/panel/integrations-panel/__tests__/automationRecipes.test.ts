import { isHTTPOutput, isOSCOutput } from 'ontime-types';

import {
  defaultValues,
  eventFieldOptions,
  findInvalidField,
  forOntimeCloud,
  listedRecipes,
  recipeGroups,
  searchRecipes,
} from '../automationRecipes';
import { makeFieldList } from '../automationUtils';

const recipes = recipeGroups.flatMap(({ recipes }) => recipes);
const findRecipe = (title: string) => recipes.find((recipe) => recipe.title === title)!;

describe('automationRecipes', () => {
  const builtWithDefaults = recipes.map((recipe) => recipe.build(defaultValues(recipe)));

  it('identifies and names every recipe uniquely', () => {
    for (const key of ['id', 'title'] as const) {
      const keys = recipes.map((recipe) => recipe[key]);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  it('only filters on fields the form can show', () => {
    const fields = makeFieldList([]).map(({ value }) => value);
    for (const filter of builtWithDefaults.flatMap(({ filter }) => filter.conditions)) {
      expect(fields).toContain(filter.field);
    }
  });

  it('points every external target at this machine by default', () => {
    const outputs = builtWithDefaults.flatMap(({ outputs }) => outputs);
    expect(outputs.filter(isOSCOutput).filter(({ targetIP }) => targetIP !== '127.0.0.1')).toEqual([]);
    expect(outputs.filter(isHTTPOutput).filter(({ url }) => !url.startsWith('http://127.0.0.1:'))).toEqual([]);
  });

  it('combines the entered values into the outputs', () => {
    const companion = findRecipe('Companion: press a button');
    expect(companion.build({ host: '10.0.0.5', port: '8000', page: '2', button: '13' }).outputs).toEqual([
      { type: 'http', url: 'http://10.0.0.5:8000/press/bank/2/13' },
    ]);

    const vmix = findRecipe('vMix: cut to an input');
    expect(vmix.build({ host: '10.0.0.6', port: '8088', input: 'Camera 1&2' }).outputs).toEqual([
      { type: 'http', url: 'http://10.0.0.6:8088/api/?Function=CutDirect&Input=Camera%201%262' },
    ]);

    const graphic = findRecipe('vMix: event title into a graphic');
    expect(
      graphic.build({
        host: '10.0.0.6',
        port: '8088',
        input: '1',
        textField: 'Name.Text',
        field: 'eventNow.custom.Song',
      }).outputs,
    ).toEqual([
      {
        type: 'http',
        url: 'http://10.0.0.6:8088/api/?Function=SetText&Input=1&SelectedName=Name.Text&Value={{eventNow.custom.Song}}',
      },
      { type: 'http', url: 'http://10.0.0.6:8088/api/?Function=OverlayInput1In&Input=1' },
    ]);
  });

  it('matches a cue from the event cue by default, or from a custom field', () => {
    const qlab = findRecipe('QLab: fire the matching cue');
    expect(qlab.build(defaultValues(qlab))).toMatchObject({
      filter: { conditions: [{ field: 'eventNow.cue', operator: 'not_equals', value: '' }] },
      outputs: [{ address: '/cue/{{eventNow.cue}}/start' }],
    });
    expect(qlab.build({ host: '127.0.0.1', port: '53000', cue: 'eventNow.custom.QLab' })).toMatchObject({
      filter: { conditions: [{ field: 'eventNow.custom.QLab', operator: 'not_equals', value: '' }] },
      outputs: [{ address: '/cue/{{eventNow.custom.QLab}}/start' }],
    });
  });

  it('offers the given event fields, then every custom field', () => {
    expect(eventFieldOptions(['cue'], [{ key: 'Song_Title', label: 'Song Title', colour: '', type: 'text' }])).toEqual([
      { value: 'eventNow.cue', label: 'Cue' },
      { value: 'eventNow.custom.Song_Title', label: 'Custom: Song Title' },
    ]);
  });

  it('sends a grandMA3 command as one quoted string', () => {
    const grandma = findRecipe('grandMA3: go to the matching cue');
    expect(grandma.build({ host: '10.0.0.7', port: '8000', executor: '201', cue: 'eventNow.cue' }).outputs).toEqual([
      {
        type: 'osc',
        targetIP: '10.0.0.7',
        targetPort: 8000,
        address: '/cmd',
        args: '"Goto Cue {{eventNow.cue}} Executor 201"',
      },
    ]);
  });

  it('leaves out OSC recipes on Ontime Cloud, and empties the targets', () => {
    const cloudGroups = forOntimeCloud(recipeGroups);
    const cloudRecipes = cloudGroups.flatMap(({ recipes }) => recipes);

    expect(cloudGroups.map(({ software }) => software)).toEqual(['Ontime', 'Companion', 'vMix', 'ProPresenter']);
    expect(cloudRecipes.flatMap(({ fields }) => fields).filter(({ kind }) => kind === 'host')).not.toHaveLength(0);
    for (const field of cloudRecipes.flatMap(({ fields }) => fields)) {
      if (field.kind === 'host') expect(field.defaultValue).toBe('');
    }
  });

  it('searches the software and titles for every word, ignoring case', () => {
    const titles = (query: string) =>
      searchRecipes(recipeGroups, query).flatMap(({ recipes }) => recipes.map(({ title }) => title));

    expect(titles('')).toHaveLength(recipes.length);
    expect(titles('qlab go')).toEqual(['QLab: GO']);
    expect(titles('PROPRESENTER')).toEqual(
      recipes.filter(({ title }) => title.startsWith('ProPresenter')).map(({ title }) => title),
    );
    expect(searchRecipes(recipeGroups, 'nothing like this')).toEqual([]);
  });

  it('requires every field and a valid port', () => {
    const qlab = findRecipe('QLab: GO');
    expect(findInvalidField(qlab, { host: '127.0.0.1', port: '53000' })).toBeUndefined();
    expect(findInvalidField(qlab, { host: '', port: '53000' })).toBe('IP address is required');
    expect(findInvalidField(qlab, { host: '127.0.0.1', port: '70000' })).toBe(
      'Port must be a number between 1 and 65535',
    );
  });

  it('lists only recipes which are not deprecated, and the software left with some', () => {
    const [qlabGo, qlabPanic] = recipeGroups.find(({ software }) => software === 'QLab')!.recipes;
    const groups = [
      { software: 'Kept', recipes: [qlabGo, { ...qlabPanic, deprecated: true as const }] },
      { software: 'Emptied', recipes: [{ ...qlabGo, deprecated: true as const }] },
    ];
    expect(listedRecipes(groups)).toEqual([{ software: 'Kept', recipes: [qlabGo] }]);
  });
});
