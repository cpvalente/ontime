import type { NextFunction, Request, Response } from 'express';

import { onlyServerMachine } from '../serverMachine.js';

function isAllowed(remoteAddress: string, headers: { host?: string; origin?: string }) {
  const req = { socket: { remoteAddress }, headers } as unknown as Request;
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn() } as unknown as Response;
  const next = vi.fn() as NextFunction;
  onlyServerMachine(req, res, next);
  return vi.mocked(next).mock.calls.length === 1;
}

describe('onlyServerMachine()', () => {
  it.each([
    ['127.0.0.1', { host: 'localhost:4001', origin: 'http://localhost:4001' }],
    ['::ffff:127.0.0.1', { host: '127.0.0.1:4001', origin: 'http://127.0.0.1:4001' }],
    ['::1', { host: '[::1]:4001', origin: 'http://localhost:3000' }],
    ['127.0.0.1', { host: 'localhost:4001' }],
  ])('allows a page on this machine (%s %o)', (address, headers) => {
    expect(isAllowed(address, headers)).toBe(true);
  });

  it.each([
    ['another device', '192.168.1.20', { host: '192.168.1.10:4001', origin: 'http://192.168.1.10:4001' }],
    ['another device naming localhost', '192.168.1.20', { host: 'localhost:4001' }],
    ['a proxy on this machine', '127.0.0.1', { host: 'ontime.example.com', origin: 'https://ontime.example.com' }],
    ['a website open on this machine', '127.0.0.1', { host: 'localhost:4001', origin: 'https://example.com' }],
    [
      'a website named after localhost',
      '127.0.0.1',
      { host: 'localhost:4001', origin: 'http://localhost.example.com' },
    ],
    ['a sandboxed custom view', '127.0.0.1', { host: 'localhost:4001', origin: 'null' }],
  ])('refuses %s', (_name, address, headers) => {
    expect(isAllowed(address, headers)).toBe(false);
  });
});
