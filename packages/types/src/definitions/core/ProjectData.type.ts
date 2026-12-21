export type ProjectData = {
  title: string;
  description: string;
  url: string;
  info: string;
  logo: string | null;
  custom: { title: string; value: string; url: string }[];
};

/**
 * Why the server loaded its project on startup, names exclude the file extension
 * - first-run: there was no previous project, the demo was loaded
 * - resumed: the project from the last session was loaded
 * - recovered: the project from the last session could not be loaded, a new project was loaded instead
 *   failedProject names it, or is empty when nothing is known of it; its file is left as it was
 */
export type ProjectStartup =
  | { reason: 'first-run'; project: string }
  | { reason: 'resumed'; project: string }
  | { reason: 'recovered'; project: string; failedProject: string };
