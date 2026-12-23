import { DatabaseModel } from 'ontime-types';

import { isNewerProject } from '../db.migration.js';

vi.mock('../../../../ONTIME_VERSION.js', () => ({ ONTIME_VERSION: '5.2.1-beta.1' }));

describe('isNewerProject()', () => {
  it.each([
    ['6.0.0', true],
    ['5.3.0', true],
    ['5.10.0', true],
    ['5.3.0-alpha.0', true],
    ['5.2.9', false],
    ['5.2.1', false],
    ['5.1.9', false],
    ['4.15.0', false],
    ['not a version', false],
    [undefined, false],
  ])('a project from version %s: %s', (version, expected) => {
    expect(isNewerProject({ settings: { version } } as Partial<DatabaseModel>)).toBe(expected);
  });
});
