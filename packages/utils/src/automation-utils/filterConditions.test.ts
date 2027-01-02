import type { FilterCondition } from 'ontime-types';

import { testConditions } from './filterConditions.js';

describe('testConditions()', () => {
  const store = { eventNow: { title: 'Keynote' } };
  const valid: FilterCondition = { field: 'eventNow.title', operator: 'equals', value: 'keynote' };

  // a project file can have conditions which the editor would not save
  it.each([
    ['a number', { ...valid, value: 5 }],
    ['no value', { field: 'eventNow.title', operator: 'not_equals' }],
    ['no field', { operator: 'equals', value: '' }],
    ['null', null],
  ])('does not meet a condition with %s, and still tests the others', (_name, condition) => {
    const invalid = condition as unknown as FilterCondition;

    expect(testConditions([invalid], 'all', store)).toBe(false);
    expect(testConditions([invalid, valid], 'all', store)).toBe(false);
    expect(testConditions([invalid, valid], 'any', store)).toBe(true);
  });
});
