import { AxiosError, AxiosHeaders, CanceledError } from 'axios';
import { describe, expect, it } from 'vitest';

import { ontimeQueryClient } from '../queryClient';

function responseError(status: number) {
  const config = { headers: new AxiosHeaders() };
  return new AxiosError('failed', undefined, config, undefined, {
    status,
    statusText: '',
    headers: {},
    config,
    data: {},
  });
}

describe('query retries', () => {
  const retry = ontimeQueryClient.getDefaultOptions().queries?.retry as (count: number, error: unknown) => boolean;

  it('does not retry a request the server refused', () => {
    expect(retry(0, responseError(404))).toBe(false);
    expect(retry(0, responseError(422))).toBe(false);
  });

  it('does not retry a cancelled request', () => {
    expect(retry(0, new CanceledError())).toBe(false);
  });

  it('retries server failures, timeouts, rate limits and unreachable servers, up to a limit', () => {
    expect(retry(0, responseError(500))).toBe(true);
    expect(retry(0, responseError(408))).toBe(true);
    expect(retry(0, responseError(429))).toBe(true);
    expect(retry(0, new AxiosError('offline', AxiosError.ERR_NETWORK))).toBe(true);
    expect(retry(5, responseError(500))).toBe(false);
  });
});
