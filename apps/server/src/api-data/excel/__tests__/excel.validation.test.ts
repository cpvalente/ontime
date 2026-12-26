import type { Request, Response } from 'express';
import { defaultImportMap } from 'ontime-utils';

import { validateImportMapOptions } from '../excel.validation.js';

function validate(body: unknown) {
  const req = { body } as Request;
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
  const next = vi.fn();
  validateImportMapOptions(req, res as unknown as Response, next);
  return { req, res, next };
}

describe('validateImportMapOptions', () => {
  it('passes the whole import map on, with its custom columns', () => {
    const options = { ...defaultImportMap, custom: { Lighting: 'lx' } };
    const { req, next } = validate({ options });
    expect(next).toHaveBeenCalled();
    expect(req.body).toEqual({ options });
  });

  it('rejects an incomplete import map', () => {
    const { res, next } = validate({ options: { worksheet: 'Sheet1' } });
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(422);
  });
});
