// @vitest-environment happy-dom
import { QueryClientProvider } from '@tanstack/react-query';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import * as db from '../../../../../common/api/projects';
import { ontimeQueryClient } from '../../../../../common/queryClient';
import { useDialogStore } from '../../../../../common/stores/dialogStore';
import IncompleteProject from '../../../../../views/editor/incomplete-project/IncompleteProject';
import ManageProjects from '../ManageProjects';

const loaded = { id: 'a', name: 'show' };
let root: ReturnType<typeof createRoot>;
let importProject: ReturnType<typeof vi.spyOn>;
let createProjectFromJson: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.spyOn(db, 'getProjects').mockResolvedValue({ files: [], loadedProjectId: '', skipped: 0 });
  importProject = vi.spyOn(db, 'importProject').mockResolvedValue(loaded);
  createProjectFromJson = vi.spyOn(db, 'createProjectFromJson').mockResolvedValue({ ...loaded, leftOut: [] });
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () =>
    root.render(
      <QueryClientProvider client={ontimeQueryClient}>
        <MemoryRouter>
          <ManageProjects />
          <IncompleteProject />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  );
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = '';
  useDialogStore.getState().setIncompleteProject(null);
  ontimeQueryClient.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function pick(file: File) {
  const input = document.querySelector<HTMLInputElement>('[data-testid="file-input"]')!;
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

it('imports an exported project as soon as it is picked', async () => {
  const file = new File(['zip'], 'show.ontime');

  await pick(file);

  expect(importProject).toHaveBeenCalledExactlyOnceWith(file);
  expect(createProjectFromJson).not.toHaveBeenCalled();
});

it('starts a new project from a JSON file as soon as it is picked', async () => {
  const file = new File(['{}'], 'show.json');

  await pick(file);

  expect(createProjectFromJson).toHaveBeenCalledExactlyOnceWith(file);
  expect(importProject).not.toHaveBeenCalled();
});

it('shows why a project was not imported', async () => {
  importProject.mockRejectedValueOnce(new Error('It is damaged'));
  await pick(new File(['zip'], 'show.ontime'));
  expect(document.body.textContent).toContain('Could not open "show.ontime": It is damaged');

  await pick(new File(['text'], 'notes.txt'));
  expect(document.body.textContent).toContain('Use a project exported by Ontime (.ontime)');
});

it('says what a project from JSON started without', async () => {
  createProjectFromJson.mockResolvedValueOnce({ ...loaded, leftOut: ['css', 'translations'] });

  await pick(new File(['{}'], 'show.json'));

  expect(document.body.textContent).toContain(
    '"show" was started without the CSS override and the custom translations.',
  );
});
