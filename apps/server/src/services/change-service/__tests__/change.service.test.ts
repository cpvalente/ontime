import { RefetchKey } from 'ontime-types';

import { sendRefetch } from '../../../adapters/WebsocketAdapter.js';
import { notifyChange } from '../change.service.js';

vi.mock('../../../adapters/WebsocketAdapter.js', () => ({ sendRefetch: vi.fn<typeof sendRefetch>() }));

const flush = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(() => {
  vi.mocked(sendRefetch).mockClear();
});

describe('notifyChange()', () => {
  it('tells clients to refetch at the end of the event loop', async () => {
    notifyChange({ target: RefetchKey.Settings });
    expect(sendRefetch).not.toHaveBeenCalled();

    await flush();
    expect(sendRefetch).toHaveBeenCalledExactlyOnceWith(RefetchKey.Settings, null, undefined);
  });

  it('sends a change made several times in one cycle once, with its latest revision', async () => {
    notifyChange({ target: RefetchKey.Rundown, revision: 3, rundownId: 'a' });
    notifyChange({ target: RefetchKey.Rundown, revision: 5, rundownId: 'a' });
    notifyChange({ target: RefetchKey.Rundown, revision: 4, rundownId: 'b' });
    notifyChange({ target: RefetchKey.CustomFields });
    notifyChange({ target: RefetchKey.CustomFields });
    await flush();

    expect(vi.mocked(sendRefetch).mock.calls).toEqual([
      [RefetchKey.Rundown, 5, 'a'],
      [RefetchKey.Rundown, 4, 'b'],
      [RefetchKey.CustomFields, null, undefined],
    ]);
  });

  it('forces the refetch when any of the merged changes has no revision', async () => {
    notifyChange({ target: RefetchKey.Rundown, revision: 3, rundownId: 'a' });
    notifyChange({ target: RefetchKey.Rundown, revision: null, rundownId: 'a' });
    notifyChange({ target: RefetchKey.Rundown, revision: 7, rundownId: 'a' });
    await flush();

    expect(sendRefetch).toHaveBeenCalledExactlyOnceWith(RefetchKey.Rundown, null, 'a');
  });

  it('sends only a full refetch when one is queued', async () => {
    notifyChange({ target: RefetchKey.Rundown, revision: 3, rundownId: 'a' });
    notifyChange({ target: RefetchKey.All });
    notifyChange({ target: RefetchKey.ProjectRundowns });
    await flush();

    expect(sendRefetch).toHaveBeenCalledExactlyOnceWith(RefetchKey.All);
  });

  it('starts a new batch after sending', async () => {
    notifyChange({ target: RefetchKey.Settings });
    await flush();
    notifyChange({ target: RefetchKey.Settings });
    await flush();

    expect(sendRefetch).toHaveBeenCalledTimes(2);
  });
});
