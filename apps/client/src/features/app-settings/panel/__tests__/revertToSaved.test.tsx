// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import axios from 'axios';
import { act, type ComponentType } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  APP_SETTINGS,
  CUSTOM_FIELDS,
  PROJECT_DATA,
  TELEPROMPTER_SETTINGS,
  VIEW_SETTINGS,
} from '../../../../common/api/constants';
import { ontimePlaceholderSettings } from '../../../../common/models/OntimeSettings';
import { projectDataPlaceholder } from '../../../../common/models/ProjectData';
import { viewsSettingsPlaceholder } from '../../../../common/models/ViewSettings.type';
import ProjectData from '../project-panel/ProjectData';
import AuxTimerSettings from '../rundown-panel/AuxTimerSettings';
import RundownDefaultSettings from '../rundown-panel/RundownDefaultSettings';
import AccessSettings from '../sharing-panel/AccessSettings';
import TeleprompterSettings from '../views-panel/TeleprompterSettings';
import ViewSettings from '../views-panel/ViewSettings';

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.spyOn(axios, 'get').mockReturnValue(new Promise(() => {}));
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function renderForm(Form: ComponentType) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  queryClient.setQueryData(APP_SETTINGS, ontimePlaceholderSettings);
  queryClient.setQueryData(VIEW_SETTINGS, viewsSettingsPlaceholder);
  queryClient.setQueryData(TELEPROMPTER_SETTINGS, { script: 'note', charsPerLine: 30, heading: 'title' });
  queryClient.setQueryData(CUSTOM_FIELDS, []);
  queryClient.setQueryData(PROJECT_DATA, {
    ...projectDataPlaceholder,
    title: 'Saved title',
    custom: [{ title: 'Saved row', value: 'text', url: '' }],
  });
  await act(async () => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <Form />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  });
  // view settings suspends while its translation modal loads
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(getRevert()).toBeDefined();
  });
}

const getRevert = () =>
  Array.from(container.querySelectorAll('button')).find((button) => button.textContent === 'Revert to saved')!;

const getValues = () => [
  ...Array.from(container.querySelectorAll<HTMLInputElement>('input:not([type="checkbox"])')).map((el) => el.value),
  ...Array.from(container.querySelectorAll('[role="switch"]')).map((el) => el.getAttribute('aria-checked')),
];

async function type(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

describe('Revert to saved', () => {
  it.each([
    { name: 'project data', Form: ProjectData, field: 'input[name="title"]', value: 'Edited' },
    { name: 'a custom data row', Form: ProjectData, field: 'input[name="custom.0.title"]', value: 'Edited' },
    { name: 'access', Form: AccessSettings, field: 'input[name="editorKey"]', value: '1234' },
    { name: 'aux timers', Form: AuxTimerSettings, field: 'input[name="auxTimerNames.0"]', value: 'Edited' },
    { name: 'teleprompter', Form: TeleprompterSettings, field: 'input[name="charsPerLine"]', value: '35' },
    { name: 'view settings', Form: ViewSettings, field: '[role="switch"]' },
    { name: 'rundown defaults', Form: RundownDefaultSettings, field: '[role="switch"]' },
  ])('discards the edits in $name', async ({ Form, field, value }) => {
    await renderForm(Form);
    const saved = getValues();
    const element = container.querySelector<HTMLInputElement>(field)!;

    if (value === undefined) {
      await act(async () => element.click());
    } else {
      await type(element, value);
    }
    expect(getValues()).not.toEqual(saved);
    expect(getRevert().disabled).toBe(false);

    await act(async () => getRevert().click());

    expect(getValues()).toEqual(saved);
    expect(getRevert().disabled).toBe(true);
  });

  it('keeps the edits in project data on Escape', async () => {
    await renderForm(ProjectData);
    const title = container.querySelector<HTMLInputElement>('input[name="title"]')!;
    await type(title, 'Edited');

    await act(async () => title.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));

    expect(container.querySelector<HTMLInputElement>('input[name="title"]')!.value).toBe('Edited');
    expect(getRevert().disabled).toBe(false);
  });
});
