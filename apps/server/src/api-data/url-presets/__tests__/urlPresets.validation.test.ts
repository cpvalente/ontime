import type { Request } from 'express';
import { validationResult, type ValidationChain } from 'express-validator';

import { validateNewPreset, validateUpdatePreset, validatePresetParam } from '../urlPresets.validation.js';

it.each([
  ['create', validateNewPreset, { body: { alias: 'mainstage' } }],
  ['update', validateUpdatePreset, { body: { alias: 'mainstage' }, params: { alias: 'mainstage' } }],
  ['delete', validatePresetParam, { params: { alias: 'mainstage' } }],
])('normalises %s aliases at the request boundary', async (_action, validators, expected) => {
  const req = {
    body: {
      alias: ' MainStage ',
      target: 'timer',
      enabled: true,
      displayInNav: false,
      search: 'title=MainStage',
    },
    params: { alias: ' MAINSTAGE ' },
  } as Request;
  for (const chain of validators.slice(0, -1) as ValidationChain[]) {
    await chain.run(req);
  }

  expect(validationResult(req).array()).toEqual([]);
  expect(req).toMatchObject(expected);
  expect(req.body.search).toBe('title=MainStage');
});

it.each([
  ['external/my-view', true],
  ['external/../data', false],
  ['my-view', false],
])('a preset can target %s: %s', async (target, isAccepted) => {
  const req = { body: { alias: 'main', target, enabled: true, displayInNav: false, search: '' } } as Request;
  for (const chain of validateNewPreset.slice(0, -1) as ValidationChain[]) {
    await chain.run(req);
  }

  expect(validationResult(req).isEmpty()).toBe(isAccepted);
});

it.each([
  ['create', validateNewPreset],
  ['update', validateUpdatePreset],
])('drops access tokens from the search on %s', async (_action, validators) => {
  const req = {
    body: { alias: 'main', target: 'timer', enabled: true, displayInNav: false, search: 'token=secret&n=1' },
    params: { alias: 'main' },
  } as Request;
  for (const chain of validators.slice(0, -1) as ValidationChain[]) {
    await chain.run(req);
  }

  expect(validationResult(req).array()).toEqual([]);
  expect(req.body.search).toBe('n=1');
});
