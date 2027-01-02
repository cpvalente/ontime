import { ProjectStartup } from 'ontime-types';

import { filterProjects, getStartupMessage, getWelcomeTitle } from '../welcome.utils';

describe('getStartupMessage()', () => {
  const recovered: ProjectStartup = {
    reason: 'recovered',
    project: 'untitled',
    failedProject: 'gala',
  };

  it('has nothing to explain without a startup reason', () => {
    expect(getStartupMessage(null, false)).toBeNull();
  });

  it('has nothing to explain for a resumed session', () => {
    expect(getStartupMessage({ reason: 'resumed', project: 'gala' }, false)).toBeNull();
  });

  it('has nothing to explain on a first run', () => {
    expect(getStartupMessage({ reason: 'first-run', project: 'demo project' }, false)).toBeNull();
  });

  it('warns which project could not be loaded, and that its file is left as it was', () => {
    expect(getStartupMessage(recovered, false)).toEqual({
      type: 'warning',
      text: '"gala" could not be loaded, so a new project "untitled" was started. It is left as it was in the projects folder.',
    });
  });

  it('points Cloud users, who cannot reach the projects folder, to a backup', () => {
    expect(getStartupMessage(recovered, true)?.text).toMatch(/Import a backup of the project to restore it\.$/);
  });

  it('does not quote an empty name when the last project is unknown', () => {
    expect(getStartupMessage({ ...recovered, failedProject: '' }, false)).toEqual({
      type: 'warning',
      text: 'The last project could not be loaded, so a new project "untitled" was started.',
    });
  });
});

describe('getWelcomeTitle()', () => {
  it('greets a resumed session back', () => {
    expect(getWelcomeTitle({ reason: 'resumed', project: 'my show' })).toBe('Welcome back');
  });

  it.each([null, { reason: 'first-run', project: 'demo project' } as const])('welcomes otherwise', (startup) => {
    expect(getWelcomeTitle(startup)).toBe('Welcome to Ontime');
  });
});

describe('filterProjects()', () => {
  const projects = [
    { id: 'b', name: 'Élan gala', title: '', updatedAt: '' },
    { id: 'a', name: 'summit', title: 'Annual Innovation Summit', updatedAt: '' },
    { id: 'c', name: 'elan rehearsal', title: '', updatedAt: '' },
  ];

  it.each([
    ['ignores case and accents and keeps the order', 'ELAN', ['b', 'c']],
    ['finds a project by its title', 'innovation', ['a']],
    ['keeps every project without a query', ' ', ['b', 'a', 'c']],
    ['may find nothing', 'broadcast', []],
  ])('%s', (_name, query, expected) => {
    expect(filterProjects(projects, query).map(({ id }) => id)).toEqual(expected);
  });
});
