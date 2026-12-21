import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { NextFunction, Request, Response } from 'express';

import { serveLoadedProjectFolder } from '../serveLoadedProjectFolder.js';

const failure = vi.hoisted(() => ({ error: undefined as Error | undefined }));

vi.mock('express', async (importOriginal) => {
  const actual = await importOriginal<{ default: Record<string, unknown> }>();
  const realStatic = actual.default.static as (...args: unknown[]) => unknown;
  // a failure is made on demand, everything else is served by the real handler
  return {
    ...actual,
    default: {
      ...actual.default,
      static: (...args: unknown[]) => {
        const real = realStatic(...args) as (...rest: unknown[]) => void;
        return (...rest: unknown[]) =>
          failure.error ? (rest[2] as (error: Error) => void)(failure.error) : real(...rest);
      },
    },
  };
});

let folder: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'ontime-serve-'));
});

afterEach(() => {
  failure.error = undefined;
  rmSync(folder, { recursive: true, force: true });
});

function run(handler: ReturnType<typeof serveLoadedProjectFolder>, url: string) {
  const req = { method: 'GET', url, originalUrl: url, headers: {}, path: url } as unknown as Request;
  const res = { sendStatus: vi.fn() } as unknown as Response;
  const next = vi.fn() as unknown as NextFunction;
  const onDone = new Promise<void>((resolve) => {
    (next as unknown as ReturnType<typeof vi.fn>).mockImplementation(() => resolve());
    (res.sendStatus as unknown as ReturnType<typeof vi.fn>).mockImplementation(() => resolve());
  });
  handler(req, res, next);
  return { res, next, onDone };
}

describe('serveLoadedProjectFolder()', () => {
  it('answers 404 itself when the file is not there', async () => {
    const { res, next, onDone } = run(
      serveLoadedProjectFolder(() => folder),
      '/missing.png',
    );
    await onDone;
    expect(res.sendStatus).toHaveBeenCalledWith(404);
    expect(next).not.toHaveBeenCalled();
  });

  it('passes an error of the static handler on, and does not answer it as a miss', async () => {
    failure.error = new Error('Disk failure');
    const onMiss = vi.fn();

    const { next, onDone } = run(
      serveLoadedProjectFolder(() => folder, { onMiss }),
      '/file.txt',
    );
    await onDone;

    expect(next).toHaveBeenCalledWith(failure.error);
    expect(onMiss).not.toHaveBeenCalled();
  });
});
