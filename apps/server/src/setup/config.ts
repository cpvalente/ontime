import { MILLIS_PER_MINUTE } from 'ontime-utils';

export const timerConfig = {
  skipLimit: 1000, // threshold of skip for recalculating, values lower than updateRate can cause issues with rolling over midnight
  updateRate: 32, // how often do we update the timer
  triggerAhead: 10, // how far ahead do we trigger the end event
  auxTimerDefault: 5 * MILLIS_PER_MINUTE, // default aux timer duration
};

export const config = {
  appState: 'app-state.json',
  crash: 'crash logs',
  demoProject: 'demo project',
  newProject: 'new project',
  defaultServerPort: 4001,
  database: {
    directory: 'db',
    filename: 'db.json',
  },
  projects: 'projects',
  import: 'import',
  sheets: {
    directory: 'sheets',
  },
  restoreFile: 'ontime.restore',
  logs: {
    directory: 'logs',
    filename: 'ontime.log',
    previous: 'ontime.previous.log',
  },
  user: 'user',
  uploads: 'uploads',
  logo: 'logo',
};
