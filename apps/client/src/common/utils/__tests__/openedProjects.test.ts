// @vitest-environment happy-dom
import { Playback } from 'ontime-types';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import * as db from '../../api/projects';
import * as runtime from '../../api/runtime';
import { useDialogStore } from '../../stores/dialogStore';
import { importOpenedProjects } from '../openedProjects';

const show = { name: 'show.ontime', data: new Uint8Array([1]) };
const encore = { name: 'encore.ontime', data: new Uint8Array([2]) };

let importProject: ReturnType<typeof vi.spyOn>;
let getPlayback: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  importProject = vi.spyOn(db, 'importProject').mockResolvedValue({ id: 'a', name: 'show' });
  getPlayback = vi.spyOn(runtime, 'getPlayback').mockResolvedValue(Playback.Stop);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  useDialogStore.getState().clearDialog();
});

/** stands in for the main process, holding the files the user opened */
function openFiles(waiting: object[], isConfirmed = false) {
  const invoke = vi.fn(async (channel: string, ..._args: unknown[]) => {
    if (channel === 'take-project-file') return waiting.shift() ?? null;
    if (channel === 'confirm-project-import') return isConfirmed;
  });
  const on = vi.fn();
  vi.stubGlobal('process', { ...process, type: 'renderer' });
  vi.stubGlobal('ipcRenderer', { invoke, on });
  importOpenedProjects();
  return { invoke, notify: on.mock.calls[0][1] as () => Promise<void>, waiting };
}

const importedNames = () => importProject.mock.calls.map(([file]: unknown[]) => (file as File).name);

it('imports files opened before the client loaded, and while it runs, without asking', async () => {
  const { invoke, notify, waiting } = openFiles([show]);
  await vi.waitFor(() => expect(invoke).toHaveBeenCalledTimes(2));

  waiting.push(encore);
  notify();

  await vi.waitFor(() => expect(importedNames()).toEqual(['show.ontime', 'encore.ontime']));
  expect(invoke).not.toHaveBeenCalledWith('confirm-project-import', expect.anything());
});

it.each([
  { isConfirmed: false, imported: [] },
  { isConfirmed: true, imported: ['show.ontime'] },
])('asks before it stops playback, confirmed: $isConfirmed', async ({ isConfirmed, imported }) => {
  getPlayback.mockResolvedValue(Playback.Pause);
  const { invoke } = openFiles([show], isConfirmed);

  await vi.waitFor(() => expect(invoke).toHaveBeenCalledTimes(3));
  expect(invoke).toHaveBeenCalledWith('confirm-project-import', 'show.ontime');
  expect(importedNames()).toEqual(imported);
});

it.each([
  { startup: { reason: 'resumed', project: 'show' } as const, dialog: null },
  { startup: { reason: 'recovered', project: 'new', failedProject: 'show' } as const, dialog: 'welcome' },
  { startup: { reason: 'first', project: 'demo' } as const, hasLegacyProjects: true, dialog: 'welcome' },
])(
  'after an import, the welcome dialog of a $startup.reason start is $dialog',
  async ({ startup, hasLegacyProjects, dialog }) => {
    useDialogStore.getState().setDialog('welcome', startup, hasLegacyProjects);
    const { invoke } = openFiles([show]);

    // the next file is only asked for once the import is done
    await vi.waitFor(() => expect(invoke).toHaveBeenCalledTimes(2));
    expect(useDialogStore.getState().showDialog).toBe(dialog);
  },
);

it('reports a failed import and continues with the next file', async () => {
  importProject.mockRejectedValueOnce(new Error('It is damaged'));
  const { invoke } = openFiles([show, encore]);

  await vi.waitFor(() => expect(importedNames()).toEqual(['show.ontime', 'encore.ontime']));
  expect(invoke).toHaveBeenCalledWith('project-import-failed', 'show.ontime', 'It is damaged');
});

it('imports files opened after electron failed to answer', async () => {
  const { invoke, notify, waiting } = openFiles([]);
  await vi.waitFor(() => expect(invoke).toHaveBeenCalledTimes(1));
  // lets the import which runs on load finish
  await new Promise((resolve) => setTimeout(resolve));

  invoke.mockRejectedValueOnce(new Error('No answer'));
  await expect(notify()).rejects.toThrow('No answer');

  waiting.push(show);
  await notify();
  expect(importedNames()).toEqual(['show.ontime']);
});
