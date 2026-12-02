import { expect, vi } from 'vitest';

import { getProjectFiles } from '../project.utils.js';

vi.mock('fs/promises', () => {
  const mockFiles = ['file1.json', 'file2.json', 'file3.json', 'document.txt', 'image.png'];
  const mockStats = {
    birthtime: new Date('2020-01-01'),
    mtime: new Date('2021-01-01'),
  };
  const mockContents: Record<string, string> = {
    'file1.json': JSON.stringify({ projectId: 'project-1', project: { title: 'Main show' }, revision: 7 }),
  };

  return {
    readdir: vi.fn().mockResolvedValue(mockFiles),
    stat: vi.fn().mockResolvedValue(mockStats),
    readFile: vi.fn().mockImplementation(async (filePath: string) => {
      const content = Object.entries(mockContents).find(([file]) => filePath.endsWith(file))?.[1];
      if (content === undefined) throw new Error('not found');
      return content;
    }),
  };
});

describe('getProjectFiles test', () => {
  it('should return a list of project .json files', async () => {
    const { readdir, stat } = await import('fs/promises');

    const result = await getProjectFiles();

    const updatedAt = new Date('2021-01-01').toISOString();
    expect(result).toEqual([
      { filename: 'file1', updatedAt, id: 'project-1', title: 'Main show', revision: 7 },
      // files which cannot be read
      { filename: 'file2', updatedAt, id: '', title: '', revision: 0 },
      { filename: 'file3', updatedAt, id: '', title: '', revision: 0 },
    ]);
    expect(readdir).toHaveBeenCalled();
    expect(stat).toHaveBeenCalledTimes(3);
  });
});
