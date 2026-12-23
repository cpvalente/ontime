import { RefetchKey } from 'ontime-types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const environment = vi.hoisted(() => ({ isOntimeCloud: true, cloudWarning: 'STAGE EXPIRES AT 16:30' }));
const sendRefetch = vi.hoisted(() => vi.fn());

vi.mock('../../../setup/environment.js', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  get isOntimeCloud() {
    return environment.isOntimeCloud;
  },
  get cloudWarning() {
    return environment.cloudWarning;
  },
}));
vi.mock('../../../adapters/WebsocketAdapter.js', () => ({ socket: {}, sendRefetch }));

/** the warning is read once, when the server starts */
async function startSession(overrides: Partial<typeof environment> = {}) {
  Object.assign(environment, { isOntimeCloud: true, cloudWarning: 'STAGE EXPIRES AT 16:30' }, overrides);
  vi.resetModules();
  return import('../session.service.js');
}

describe('the warning from Ontime Cloud', () => {
  beforeEach(() => {
    sendRefetch.mockClear();
  });

  it('is there from the start, until Cloud removes it from the open views', async () => {
    const session = await startSession();
    expect(session.getCloudWarning()).toBe('STAGE EXPIRES AT 16:30');

    session.clearCloudWarning();

    expect(session.getCloudWarning()).toBeNull();
    expect(sendRefetch).toHaveBeenCalledExactlyOnceWith(RefetchKey.CloudWarning);
  });

  it.each([
    ['outside Ontime Cloud', { isOntimeCloud: false }],
    ['when it is blank', { cloudWarning: '  ' }],
  ])('is left out %s', async (_name, overrides) => {
    const session = await startSession(overrides);
    expect(session.getCloudWarning()).toBeNull();
  });
});
