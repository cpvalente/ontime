import type { Request, Response } from 'express';

import { validateGenerateUrl } from '../session.validation.js';

const link = {
  baseUrl: 'http://192.168.10.1:4001',
  path: 'timer',
  authenticate: true,
  lockConfig: false,
  lockNav: false,
};

function validate(body: unknown) {
  const req = { body } as Request;
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
  const next = vi.fn();
  validateGenerateUrl(req, res as unknown as Response, next);
  return { req, res, next };
}

describe('validateGenerateUrl', () => {
  it('matches the preset to the lowercase aliases', () => {
    const { req, next } = validate({ ...link, preset: ' MainStage ' });
    expect(next).toHaveBeenCalled();
    expect(req.body).toEqual({ ...link, preset: 'mainstage' });
  });

  it.each(['authenticate', 'lockConfig', 'lockNav'])(
    "rejects the text 'false' in %s, it would read as true",
    (flag) => {
      const { res, next } = validate({ ...link, [flag]: 'false' });
      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(422);
    },
  );
});
