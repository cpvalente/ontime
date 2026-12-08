import { defaultValues, findInvalidField, forOntimeCloud, recipeGroups } from '../automationRecipes';

const recipes = recipeGroups.flatMap(({ recipes }) => recipes);
const findRecipe = (title: string) => recipes.find((recipe) => recipe.title === title)!;

describe('automationRecipes', () => {
  it('builds the filter and outputs from the entered values', () => {
    const qlab = findRecipe('QLab: fire the matching cue');

    expect(qlab.build({ ...defaultValues(qlab), host: '10.0.0.5', cue: 'eventNow.custom.QLab' })).toEqual({
      filter: { rule: 'all', conditions: [{ field: 'eventNow.custom.QLab', operator: 'not_equals', value: '' }] },
      outputs: [
        {
          type: 'osc',
          targetIP: '10.0.0.5',
          targetPort: 53000,
          address: '/cue/{{eventNow.custom.QLab}}/start',
          args: '',
        },
      ],
    });
  });

  it('requires every field and a valid port', () => {
    const qlab = findRecipe('QLab: GO');

    expect(findInvalidField(qlab, { host: '127.0.0.1', port: '53000' })).toBeUndefined();
    expect(findInvalidField(qlab, { host: '', port: '53000' })).toBe('IP address is required');
    expect(findInvalidField(qlab, { host: '127.0.0.1', port: '70000' })).toBe(
      'Port must be a number between 1 and 65535',
    );
  });

  it('leaves out OSC recipes on Ontime Cloud', () => {
    const cloudSoftware = forOntimeCloud(recipeGroups).map(({ software }) => software);

    expect(cloudSoftware).not.toContain('QLab');
    expect(cloudSoftware).toContain('Companion');
  });
});
