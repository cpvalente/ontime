// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { PROJECT_DATA, PROJECT_LIST } from '../../../../../common/api/constants';
import ProjectData from '../ProjectData';

vi.mock('../../../../../common/api/projects', () => ({ getProjects: vi.fn() }));

const project = { title: 'First', description: '', url: '', info: '', logo: null, custom: [] };
let queryClient: QueryClient;
let root: ReturnType<typeof createRoot>;
let container: HTMLDivElement;

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  queryClient.setQueryData(PROJECT_LIST, { files: [], loadedProjectId: 'first', skipped: 0 });
  queryClient.setQueryData(PROJECT_DATA, project);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () =>
    root.render(
      <QueryClientProvider client={queryClient}>
        <ProjectData />
      </QueryClientProvider>,
    ),
  );
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

/** query observers are told of new data in a task of its own */
const receive = (setData: () => void) =>
  act(async () => {
    setData();
    await new Promise((resolve) => setTimeout(resolve));
  });

const title = () => container.querySelector('input[name="title"]') as HTMLInputElement;
const saveButton = () => container.querySelector('button[type="submit"]') as HTMLButtonElement;

async function typeTitle(value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(title(), value);
    title().dispatchEvent(new Event('input', { bubbles: true }));
  });
}

it.each(['before', 'after'])('drops edits when another project is loaded, its data arriving %s', async (order) => {
  await typeTitle('Edited');
  expect(saveButton().disabled).toBe(false);

  const receiveData = () => receive(() => queryClient.setQueryData(PROJECT_DATA, { ...project, title: 'Second' }));
  if (order === 'before') await receiveData();
  await receive(() => queryClient.setQueryData(PROJECT_LIST, { files: [], loadedProjectId: 'second', skipped: 0 }));
  if (order === 'after') await receiveData();

  expect(title().value).toBe('Second');
  expect(saveButton().disabled).toBe(true);
});

it('saves the other fields after a logo was rejected', async () => {
  await typeTitle('Edited');
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: [new File(['text'], 'logo.txt')] });
  await act(async () => input.dispatchEvent(new Event('change', { bubbles: true })));

  expect(container.textContent).toContain('Use a PNG, JPG, GIF, WebP or SVG image');
  expect(saveButton().disabled).toBe(false);
});
