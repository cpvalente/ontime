import type { Request } from 'express';
import type { ValidationChain } from 'express-validator';
import { validationResult } from 'express-validator';

import { projectSanitiser } from '../projectData.validation.js';

async function validate(body: object) {
  const req = { body } as Request;
  for (const chain of projectSanitiser.slice(0, -1) as ValidationChain[]) {
    await chain.run(req);
  }
  return validationResult(req)
    .array()
    .map((error) => (error.type === 'field' ? error.path : error.type));
}

describe('projectSanitiser logo', () => {
  it.each(['abc.png', '', null])('accepts %j', async (logo) => {
    expect(await validate({ logo })).toEqual([]);
  });

  it.each(['../../x.png', 'a/b.png', '..\\x.png', '.hidden', '..'])('rejects %s', async (logo) => {
    expect(await validate({ logo })).toContain('logo');
  });
});
