import { countEventUsage, operators } from '../automationUtils';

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

describe('countEventUsage()', () => {
  it('counts the loaded rundown apart from all the others', () => {
    const usage = [
      { rundownId: 'morning', title: 'Morning', eventCount: 1 },
      { rundownId: 'loaded', title: 'Matinee', eventCount: 3 },
      { rundownId: 'evening', title: 'Evening', eventCount: 4 },
    ];

    expect(countEventUsage(usage, 'loaded')).toStrictEqual({ loaded: 3, unloaded: 5 });
  });
});
