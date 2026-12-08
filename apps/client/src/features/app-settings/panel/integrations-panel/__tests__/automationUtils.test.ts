import { operators } from '../automationUtils';

describe('automation form options', () => {
  it('offers the complete filter operator contract', () => {
    expect(operators.map(({ value }) => value)).toEqual([
      'equals',
      'not_equals',
      'contains',
      'not_contains',
      'greater_than',
      'less_than',
    ]);
  });
});
