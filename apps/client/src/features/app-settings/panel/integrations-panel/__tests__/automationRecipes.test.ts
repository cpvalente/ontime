import { isHTTPOutput, isOSCOutput } from 'ontime-types';

import { defaultValues, findInvalidField, forOntimeCloud, recipeGroups } from '../automationRecipes';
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
    for (const filter of builtWithDefaults.flatMap(({ filters }) => filters)) {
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
    expect(companion.build({ host: '10.0.0.5', port: '12000', page: '2', row: '1', column: '3' }).outputs).toEqual([
      { type: 'osc', targetIP: '10.0.0.5', targetPort: 12000, address: '/location/2/1/3/press', args: '' },
    ]);

    const vmix = findRecipe('vMix: cut to an input');
    expect(vmix.build({ host: '10.0.0.6', port: '8088', input: 'Camera 1&2' }).outputs).toEqual([
      { type: 'http', url: 'http://10.0.0.6:8088/api/?Function=CutDirect&Input=Camera%201%262' },
    ]);
  });

  it('leaves out OSC recipes on Ontime Cloud, and empties the targets', () => {
    const cloudGroups = forOntimeCloud(recipeGroups);
    const cloudRecipes = cloudGroups.flatMap(({ recipes }) => recipes);

    expect(cloudGroups.map(({ software }) => software)).toEqual(['Ontime', 'vMix', 'ProPresenter']);
    expect(cloudRecipes.flatMap(({ fields }) => fields).filter(({ kind }) => kind === 'host')).not.toHaveLength(0);
    for (const field of cloudRecipes.flatMap(({ fields }) => fields)) {
      if (field.kind === 'host') expect(field.defaultValue).toBe('');
    }
  });

  it('requires every field and a valid port', () => {
    const qlab = findRecipe('QLab: GO');
    expect(findInvalidField(qlab, { host: '127.0.0.1', port: '53000' })).toBeUndefined();
    expect(findInvalidField(qlab, { host: '', port: '53000' })).toBe('IP address is required');
    expect(findInvalidField(qlab, { host: '127.0.0.1', port: '70000' })).toBe(
      'Port must be a number between 1 and 65535',
    );
  });
});
