import { ProjectStartup, ProjectSummary } from 'ontime-types';

type StartupMessage = { type: 'info' | 'warning'; text: string };

/**
 * Explains which project the server loaded on startup
 * Without a startup reason, eg: the dialog opened from the menu, there is nothing to explain
 * @param isCloud the projects folder is not reachable in Ontime Cloud
 * A resumed session or a first run needs no message, the title and the loaded row say it
 */
export function getStartupMessage(projectStartup: ProjectStartup | null, isCloud: boolean): StartupMessage | null {
  switch (projectStartup?.reason) {
    case 'recovered': {
      const { failedProject, project } = projectStartup;
      // the name is unknown when the last project is not in the folder at all
      if (!failedProject) {
        return {
          type: 'warning',
          text: `The last project could not be loaded, so a new project "${project}" was started.`,
        };
      }
      const recovery = isCloud
        ? 'Import a backup of the project to restore it.'
        : 'It is left as it was in the projects folder.';
      return {
        type: 'warning',
        text: `"${failedProject}" could not be loaded, so a new project "${project}" was started. ${recovery}`,
      };
    }
    default:
      return null;
  }
}

/**
 * A resumed session greets the user back, so it does not read as a fresh start
 */
export function getWelcomeTitle(projectStartup: ProjectStartup | null): string {
  return projectStartup?.reason === 'resumed' ? 'Welcome back' : 'Welcome to Ontime';
}

/** lower case and without accents, so "elan" finds "Élan" */
function normaliseSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

export function filterProjects(projects: ProjectSummary[], query: string): ProjectSummary[] {
  const search = normaliseSearch(query.trim());
  if (!search) return projects;
  return projects.filter(({ name, title }) => [name, title].some((text) => normaliseSearch(text).includes(search)));
}
