import type { Request, Response } from 'express';
import { z } from 'zod';

import { paramsWithId, validateBody, validateParams, validateQuery } from '../validation.js';

const schema = z.object({ name: z.string().trim().min(1, 'Name cannot be blank'), size: z.number().optional() });

function run(middleware: ReturnType<typeof validateBody>, req: Partial<Request>) {
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
  const next = vi.fn();
  middleware(req as Request, res as unknown as Response, next);
  return { req, res, next };
}

describe('validateBody()', () => {
  it('replaces the body with the parsed value', () => {
    const { req, next } = run(validateBody(schema), { body: { name: ' show ', other: 1 } });
    expect(req.body).toEqual({ name: 'show' });
    expect(next).toHaveBeenCalledOnce();
  });

  it.each([
    ['a message written in the schema as it is', { name: '' }, 'Name cannot be blank'],
    [
      'the field a zod message is about',
      { name: 'a', size: 'b' },
      'size: Invalid input: expected number, received string',
    ],
    ['every problem', { name: '', size: 'b' }, /^Name cannot be blank; size: /],
    ['a missing body', undefined, 'Invalid input: expected object, received undefined'],
  ])('answers 422 with %s', (_name, body, message) => {
    const { res, next } = run(validateBody(schema), { body });
    expect(res.status).toHaveBeenCalledWith(422);
    expect(res.json).toHaveBeenCalledWith({
      message: typeof message === 'string' ? message : expect.stringMatching(message),
    });
    expect(next).not.toHaveBeenCalled();
  });
});

describe('paramsWithId', () => {
  it('trims the id and keeps the other params of the route', () => {
    const { req, next } = run(paramsWithId, { params: { rundownId: 'rundown', id: ' entry ' } });

    expect(next).toHaveBeenCalledOnce();
    expect(req.params).toStrictEqual({ rundownId: 'rundown', id: 'entry' });
  });

  it('refuses a blank id', () => {
    const { res, next } = run(paramsWithId, { params: { id: ' ' } });

    expect(res.status).toHaveBeenCalledWith(422);
    expect(next).not.toHaveBeenCalled();
  });
});

describe('validateParams()', () => {
  it('validates the params, not the body', () => {
    expect(run(validateParams(schema), { params: { name: 'a' }, body: {} }).next).toHaveBeenCalledOnce();
    expect(run(validateParams(schema), { params: { name: '' }, body: { name: 'a' } }).next).not.toHaveBeenCalled();
  });
});

describe('validateQuery()', () => {
  it('replaces the query, which express only has a getter for', () => {
    const req = Object.create({
      get query() {
        return { name: ' show ', other: '1' };
      },
    });
    run(validateQuery(schema), req);
    expect(req.query).toEqual({ name: 'show' });
  });
});
