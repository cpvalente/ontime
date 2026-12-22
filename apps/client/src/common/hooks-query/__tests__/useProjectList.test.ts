import { ProjectSummary } from 'ontime-types';

import { orderProjects } from '../useProjectList';

const makeFile = (id: string, name: string, updatedAt: string): ProjectSummary => ({
  id,
  name,
  updatedAt,
  title: '',
  revision: 0,
});

describe('orderProjects()', () => {
  // a project is found by its id, not by its name
  const files = [
    makeFile('id-b', 'show', '2026-01-02T00:00:00.000Z'),
    makeFile('id-a', 'show copy', '2026-01-03T00:00:00.000Z'),
    makeFile('id-c', 'alpha', '2026-01-01T00:00:00.000Z'),
  ];

  it('keeps the loaded project, found by its id, on top whatever the sort', () => {
    expect(orderProjects(files, 'id-c', 'modified-desc').map((file) => file.id)).toEqual(['id-c', 'id-a', 'id-b']);
    expect(orderProjects(files, 'id-b', 'alphabetical-asc').map((file) => file.id)).toEqual(['id-b', 'id-c', 'id-a']);
  });

  it('sorts without a loaded project', () => {
    expect(orderProjects(files, '', 'alphabetical-asc').map((file) => file.id)).toEqual(['id-c', 'id-b', 'id-a']);
    expect(orderProjects(files, '', 'modified-asc').map((file) => file.id)).toEqual(['id-c', 'id-b', 'id-a']);
  });

  it('does not change the list it is given', () => {
    const before = files.map((file) => file.id);
    orderProjects(files, 'id-c', 'modified-desc');
    expect(files.map((file) => file.id)).toEqual(before);
  });
});
