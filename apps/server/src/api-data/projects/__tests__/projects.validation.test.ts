import type { Request, Response } from 'express';

import { makeNewProject, makeProjectId } from '../../../models/dataModel.js';
import {
  validateNameBody,
  validateNewProject,
  validatePatchProject,
  validateProjectIdParam,
  validateQuickProject,
} from '../projects.validation.js';

/** the parsed value, or the message of the 422 */
function validate(middleware: typeof validateNameBody, value: unknown, source: 'body' | 'params' = 'body') {
  const req = { [source]: value } as unknown as Request;
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
  const next = vi.fn();
  middleware(req, res as unknown as Response, next);
  if (next.mock.calls.length === 0) {
    expect(res.status).toHaveBeenCalledWith(422);
    return res.json.mock.calls[0][0].message;
  }
  return req[source];
}

describe('validatePatchProject', () => {
  it('accepts every section of a project as it is', () => {
    const { projectId: _id, revision: _revision, ...sections } = makeNewProject();
    expect(validate(validatePatchProject, sections)).toEqual(sections);
  });

  it('drops what is not a section', () => {
    expect(validate(validatePatchProject, { projectId: 'x', revision: 9, osc: {}, other: 1 })).toStrictEqual({});
  });

  it.each([
    ['rundowns', []],
    ['project', 'x'],
    ['settings', null],
    ['viewSettings', []],
    ['urlPresets', {}],
    ['customFields', {}],
    ['teleprompter', 1],
  ])('refuses %s when it is not that section', (key, value) => {
    expect(validate(validatePatchProject, { [key]: value })).toMatch(new RegExp(`^${key}: `));
  });

  it.each(['x', {}, { triggers: [], automations: {} }])(
    'refuses incomplete automation %j, which replaces the stored one whole',
    (automation) => {
      expect(validate(validatePatchProject, { automation })).toMatch(/^automation/);
    },
  );

  it('refuses partial phase thresholds, which the runtime cannot resolve', () => {
    const phaseThresholds = { warning: { unit: 'time', value: 1000 } };
    expect(validate(validatePatchProject, { settings: { phaseThresholds } })).toMatch(/phaseThresholds/);
  });

  it('refuses partial rundown defaults', () => {
    expect(validate(validatePatchProject, { settings: { rundownDefaults: { linkPrevious: false } } })).toMatch(
      /rundownDefaults/,
    );
  });
});

describe('validateNewProject', () => {
  it('takes a name and the project fields', () => {
    expect(validate(validateNewProject, { name: ' show ', title: 'Show', other: 1 })).toStrictEqual({
      name: 'show',
      title: 'Show',
    });
  });

  it('refuses a logo which is a path', () => {
    expect(validate(validateNewProject, { name: 'show', logo: '../../etc/x.png' })).toBe('Logo must be a file name');
  });
});

describe('validateQuickProject', () => {
  it('needs a title, the settings and the rundown are optional', () => {
    expect(validate(validateQuickProject, { project: { title: '' } })).toStrictEqual({
      project: { title: '' },
      settings: {},
      rundown: {},
    });
    expect(validate(validateQuickProject, { settings: {} })).toMatch(/^project: /);
    expect(validate(validateQuickProject, { project: { title: 'a' }, settings: { timeFormat: '13' } })).toMatch(
      /^settings.timeFormat: /,
    );
    expect(validate(validateQuickProject, { project: { title: 'a' }, rundown: { title: 'x'.repeat(65) } })).toMatch(
      /Rundown title must be 64 characters or fewer/,
    );
  });
});

describe('validateNameBody', () => {
  it.each([undefined, 5, '', '   ', 'x'.repeat(101)])('refuses %j and says what a name is', (name) => {
    expect(validate(validateNameBody, { name })).toBe('Name must be 1 to 100 characters');
  });
});

describe('project ids', () => {
  it('are accepted from the params', () => {
    const id = makeProjectId();
    expect(validate(validateProjectIdParam, { id }, 'params')).toEqual({ id });
  });

  it.each([undefined, 'demo project.json', '../x', makeProjectId().toUpperCase()])('refuse %j', (id) => {
    expect(validate(validateProjectIdParam, { id }, 'params')).toBe('Not a project id');
  });
});
