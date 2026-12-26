// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';

import { useDialogStore } from '../../stores/dialogStore';
import { closeWelcomeOnOpenedProject } from '../openedProjects';

afterEach(() => {
  vi.unstubAllGlobals();
  useDialogStore.getState().clearDialog();
});

it.each([
  { startup: { reason: 'resumed', project: 'show' } as const, dialog: null },
  { startup: { reason: 'recovered', project: 'new', failedProject: 'show' } as const, dialog: 'welcome' },
  { startup: { reason: 'first', project: 'demo' } as const, hasLegacyProjects: true, dialog: 'welcome' },
])(
  'after a project is opened, the welcome dialog of a $startup.reason start is $dialog',
  ({ startup, hasLegacyProjects, dialog }) => {
    const on = vi.fn();
    vi.stubGlobal('process', { ...process, type: 'renderer' });
    vi.stubGlobal('ipcRenderer', { on });
    closeWelcomeOnOpenedProject();
    useDialogStore.getState().setDialog('welcome', startup, hasLegacyProjects);

    const [channel, notify] = on.mock.calls[0];
    expect(channel).toBe('project-opened');
    notify();

    expect(useDialogStore.getState().showDialog).toBe(dialog);
  },
);
