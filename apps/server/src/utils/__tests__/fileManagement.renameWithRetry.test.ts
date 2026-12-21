import { renameWithRetry } from '../fileManagement.js';

const busy = () => Object.assign(new Error('busy'), { code: 'EPERM' });

describe('renameWithRetry()', () => {
  it('retries while the rename fails with EPERM, and succeeds once it can', async () => {
    const renameFn = vi.fn().mockRejectedValueOnce(busy()).mockRejectedValueOnce(busy()).mockResolvedValue(undefined);

    await renameWithRetry('a', 'b', { renameFn, backoff: [1, 1, 1] });

    expect(renameFn).toHaveBeenCalledTimes(3);
  });

  it('throws the error when the rename keeps failing', async () => {
    const renameFn = vi.fn().mockRejectedValue(busy());

    await expect(renameWithRetry('a', 'b', { renameFn, backoff: [1, 1, 1] })).rejects.toThrow('busy');

    expect(renameFn).toHaveBeenCalledTimes(4);
  });

  it('does not retry an error which waiting cannot fix', async () => {
    const renameFn = vi.fn().mockRejectedValue(Object.assign(new Error('gone'), { code: 'ENOENT' }));

    await expect(renameWithRetry('a', 'b', { renameFn, backoff: [1, 1] })).rejects.toThrow('gone');

    expect(renameFn).toHaveBeenCalledTimes(1);
  });
});
